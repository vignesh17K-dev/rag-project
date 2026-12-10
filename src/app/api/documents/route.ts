import { requireUserFromRequest } from "@/lib/server/auth";
import {
  assertFileAllowed,
  fixtureKeyForVersion,
  fileToBase64,
  readTextFromFile,
  scheduleDocumentProcessing,
  toDocumentSummary,
  FileValidationError,
} from "@/lib/server/documents";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import {
  addOwnerDocument,
  listOwnerDocuments,
  store,
} from "@/lib/server/store";

export async function GET(req: Request) {
  try {
    const user = requireUserFromRequest(req);
    const docs = listOwnerDocuments(user.id);
    const documents = docs.map((doc) => {
      const version = doc.activeVersionId
        ? store.versions.get(doc.activeVersionId)
        : [...store.versions.values()].find((v) => v.documentId === doc.id);
      return toDocumentSummary(doc, version ?? null);
    });
    return json({ documents });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = requireUserFromRequest(req);

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return errorResponse("A file is required.", 400);
    }

    try {
      assertFileAllowed(file);
    } catch (e) {
      if (e instanceof FileValidationError) {
        return errorResponse(e.message, e.status);
      }
      throw e;
    }

    const [textContent, fileBase64] = await Promise.all([
      readTextFromFile(file),
      fileToBase64(file),
    ]);
    const documentId = crypto.randomUUID();
    const versionId = crypto.randomUUID();
    const now = new Date();

    const doc = {
      id: documentId,
      ownerId: user.id,
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      status: "processing" as const,
      processingStage: "extracting" as const,
      activeVersionId: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    };

    const version = {
      id: versionId,
      documentId,
      ownerId: user.id,
      versionNumber: 1,
      fixtureKey: fixtureKeyForVersion(1),
      textContent,
      fileBase64,
      createdAt: now,
    };

    store.documents.set(documentId, doc);
    store.versions.set(versionId, version);
    addOwnerDocument(user.id, documentId);

    scheduleDocumentProcessing(documentId, versionId);

    return json({ document: toDocumentSummary(doc, version) }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}