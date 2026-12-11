import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import {
  generateDocumentId,
  isValidDocumentId,
} from "../../../src/lib/server/mongo/documentIds.js";
import {
  DocumentModel,
  toPublicDocument,
} from "../../../src/lib/server/mongo/models/Document.js";
import type { AppConfig } from "../config.js";
import { contentDispositionFilename } from "../lib/contentDisposition.js";
import { parseAndValidateUpload } from "../lib/documentFiles.js";
import { requireParam } from "../lib/params.js";
import { ApiError } from "../middleware/errors.js";
import { getPineconeIndex } from "../services/rag/createStore.js";
import { ingestDocument } from "../services/rag/ingestion.js";
import {
  buildStoragePath,
  type SupabaseStorage,
} from "../services/supabaseStorage.js";

function ownerObjectId(userId: string) {
  return new mongoose.Types.ObjectId(userId);
}

export function createDocumentController(
  config: AppConfig,
  storage: SupabaseStorage
) {
  async function findOwnedActiveDocument(documentId: string, userId: string) {
    if (!isValidDocumentId(documentId)) {
      throw new ApiError(
        400,
        "INVALID_DOCUMENT_ID",
        "The document id is not valid."
      );
    }
    const doc = await DocumentModel.findOne({
      documentId,
      ownerId: ownerObjectId(userId),
      deletedAt: null,
    });
    if (!doc) {
      throw new ApiError(
        404,
        "DOCUMENT_NOT_FOUND",
        "Document was not found."
      );
    }
    return doc;
  }

  async function get_documents_list(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      // get documents from database
      const docs = await DocumentModel.find({
        ownerId: ownerObjectId(userId),
        deletedAt: null,
      }).sort({ createdAt: -1 });
      res.status(200).json({
        documents: docs.map((d) => toPublicDocument(d)),
        status: "success",
        message: "Documents fetched successfully.",
      });
    } catch (err) {
      next(err);
    }
  }

  async function upload_create(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;

      const parsed = parseAndValidateUpload(
        req.file,
        config.DOCUMENT_MAX_BYTES
      );
      const documentId = generateDocumentId();

      // upload document to supabase storage
      const { storagePath } = await storage.uploadDocumentObject({
        userId,
        documentId,
        buffer: parsed.buffer,
        documentType: parsed.documentType,
        mimeType: parsed.mimeType,
      });

      try {
        // create document in database
        const doc = await DocumentModel.create({
          documentId,
          ownerId: ownerObjectId(userId),
          name: parsed.originalName,
          document_type: parsed.documentType,
          mime_type: parsed.mimeType,
          size: parsed.size,
          status: "ready",
          version: 1,
          error: null,
          storageBucket: storage.bucket,
          storagePath,
        });

        // Python-script style: split → embed → Pinecone (sync)
        try {
          await ingestDocument({
            buffer: parsed.buffer,
            documentType: parsed.documentType,
            ownerId: userId,
            documentId,
            documentName: parsed.originalName,
            config,
          });
        } catch (ingestErr) {
          console.error("Ingestion failed:", ingestErr);
          doc.status = "failed";
          doc.error = {
            code: "INGESTION_FAILED",
            message:
              ingestErr instanceof Error
                ? ingestErr.message.slice(0, 400)
                : "Indexing failed.",
          };
          await doc.save();
        }

        res.status(201).json({
          document: toPublicDocument(doc),
          status: "success",
          message:
            doc.status === "ready"
              ? "Document uploaded and indexed."
              : "Document uploaded but indexing failed.",
        });
      } catch (err) {
        await storage.removePaths([storagePath]);
        throw err;
      }
    } catch (err) {
      next(err);
    }
  }

  async function get_document_details(req: Request, res: Response, next: NextFunction) {
    try {
      // find document in database
      const doc = await findOwnedActiveDocument(
        requireParam(req.params.id, "id"),
        req.user!.id
      );
      res.status(200).json({ document: toPublicDocument(doc), status: "success", message: "Document details fetched successfully." });
    } catch (err) {
      next(err);
    }
  }

  async function get_document_file(req: Request, res: Response, next: NextFunction) {
    try {

      // find document in database
      const doc = await findOwnedActiveDocument(
        requireParam(req.params.id, "id"),
        req.user!.id
      );

      if (doc.status !== "ready" || !doc.storagePath) {
        throw new ApiError(
          409,
          "DOCUMENT_NOT_READY",
          "The document file is not available yet."
        );
      }

      const download =
        String(req.query.download ?? "false").toLowerCase() === "true";
      const disposition = download ? "attachment" : "inline";

      const { data } = await storage.downloadObject(doc.storagePath);
      const body = Buffer.from(await data.arrayBuffer());

      res.setHeader("Content-Type", doc.mime_type);
      res.setHeader(
        "Content-Disposition",
        contentDispositionFilename(doc.name, disposition)
      );
      res.setHeader("Cache-Control", "private, no-store");
      res.status(200).send(body);
    } catch (err) {
      next(err);
    }
  }

  async function upload_replace_document(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const userId = req.user!.id;
      // find document in database
      const doc = await findOwnedActiveDocument(
        requireParam(req.params.id, "id"),
        userId
      );

      const parsed = parseAndValidateUpload(
        req.file,
        config.DOCUMENT_MAX_BYTES
      );

      // get previous storage path
      const previousPath = doc.storagePath;
      // get next storage path
      const nextPath = buildStoragePath(
        userId,
        doc.documentId,
        parsed.documentType
      );

      // upload document to supabase storage
      const { storagePath } = await storage.uploadDocumentObject({
        userId,
        documentId: doc.documentId,
        buffer: parsed.buffer,
        documentType: parsed.documentType,
        mimeType: parsed.mimeType,
        upsert: previousPath === nextPath,
      });

      try {
        doc.name = parsed.originalName;
        doc.document_type = parsed.documentType;
        doc.mime_type = parsed.mimeType;
        doc.size = parsed.size;
        doc.status = "ready";
        doc.error = null;
        doc.storagePath = storagePath;
        doc.version += 1;
        await doc.save();

        if (previousPath !== storagePath) {
          await storage.removePaths([previousPath]);
        }

        try {
          // Remove prior vectors for this document, then re-index (simple replace).
          const index = await getPineconeIndex(config);
          await index.deleteMany({
            filter: {
              owner_id: { $eq: userId },
              document_id: { $eq: doc.documentId },
            },
          });
          await ingestDocument({
            buffer: parsed.buffer,
            documentType: parsed.documentType,
            ownerId: userId,
            documentId: doc.documentId,
            documentName: parsed.originalName,
            config,
          });
        } catch (ingestErr) {
          console.error("Replace ingestion failed:", ingestErr);
          doc.status = "failed";
          doc.error = {
            code: "INGESTION_FAILED",
            message:
              ingestErr instanceof Error
                ? ingestErr.message.slice(0, 400)
                : "Indexing failed.",
          };
          await doc.save();
        }

        res.status(200).json({
          document: toPublicDocument(doc),
          status: "success",
          message:
            doc.status === "ready"
              ? "Document replaced and indexed."
              : "Document replaced but indexing failed.",
        });
      } catch (err) {
        if (storagePath !== previousPath) {
          await storage.removePaths([storagePath]);
        }
        throw err;
      }
    } catch (err) {
      next(err);
    }
  }

  async function delete_document(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const documentId = requireParam(req.params.id, "id");
      if (!isValidDocumentId(documentId)) {
        throw new ApiError(
          400,
          "INVALID_DOCUMENT_ID",
          "The document id is not valid."
        );
      }

      //delete from database
      const doc = await DocumentModel.findOneAndDelete({
        documentId,
        ownerId: ownerObjectId(userId),
        deletedAt: null,
      });

      if (!doc) {
        throw new ApiError(
          404,
          "DOCUMENT_NOT_FOUND",
          "Document was not found."
        );
      }

      //remove from supabase storage
      await storage.removePaths([doc.storagePath]);

      try {
        const index = await getPineconeIndex(config);
        await index.deleteMany({
          filter: {
            owner_id: { $eq: userId },
            document_id: { $eq: documentId },
          },
        });
      } catch (err) {
        console.error("Pinecone delete failed:", err);
      }

      res.status(200).json({
        id: documentId,
        status: "deleting",
        message:
          "Document access has been revoked. Cleanup is in progress.",
      });
    } catch (err) {
      next(err);
    }
  }

  return {
    get_documents_list,
    upload_create,
    get_document_details,
    get_document_file,
    upload_replace_document,
    delete_document,
  };
}