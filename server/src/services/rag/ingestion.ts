import { Document } from "@langchain/core/documents";
import { PineconeStore } from "@langchain/pinecone";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { parse as parseCsv } from "csv-parse/sync";
import mammoth from "mammoth";
import type { AppConfig } from "../../config.js";
import type { DocumentType } from "../../lib/documentFiles.js";
import { createEmbeddings, getPineconeIndex } from "./createStore.js";

/* load text documents */
function loadUtf8Text(
  buffer: Buffer,
  metadata: Record<string, string>,
  emptyMessage: string
): Document[] {
  const text = buffer.toString("utf8").trim();
  if (!text) {
    throw new Error(emptyMessage);
  }
  return [new Document({ pageContent: text, metadata })];
}

/* load CSV documents */
function loadCsvDocuments(
  buffer: Buffer,
  metadata: Record<string, string>
): Document[] {
  const raw = buffer.toString("utf8").trim();
  if (!raw) {
    throw new Error("The CSV file is empty.");
  }

  try {
    const records = parseCsv(raw, {
      columns: true,
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];

    if (!Array.isArray(records) || records.length === 0) {
      return loadUtf8Text(buffer, metadata, "The CSV file is empty.");
    }

    const text = records
      .map((row) =>
        Object.entries(row)
          .map(([key, value]) => `${key}: ${value}`)
          .join("\n")
      )
      .join("\n\n---\n\n")
      .trim();

    if (!text) {
      return loadUtf8Text(buffer, metadata, "The CSV file is empty.");
    }

    return [new Document({ pageContent: text, metadata })];
  } catch {
    return loadUtf8Text(buffer, metadata, "The CSV file is empty.");
  }
}

/* load DOCX documents */
async function loadDocxDocuments(
  buffer: Buffer,
  metadata: Record<string, string>
): Promise<Document[]> {
  const result = await mammoth.extractRawText({ buffer });
  const text = result.value.trim();
  if (!text) {
    throw new Error("No readable text could be extracted from this DOCX.");
  }
  return [new Document({ pageContent: text, metadata })];
}

/* load PDF documents */
async function loadPdfDocuments(
  buffer: Buffer,
  metadata: Record<string, string>
): Promise<Document[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  }).promise;

  const docs: Document[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const strings: string[] = [];
    for (const item of content.items) {
      if (
        item &&
        typeof item === "object" &&
        "str" in item &&
        typeof (item as { str: unknown }).str === "string"
      ) {
        strings.push((item as { str: string }).str);
      }
    }
    const text = strings.join(" ").replace(/\s+/g, " ").trim();
    if (text) {
      docs.push(
        new Document({
          pageContent: text,
          metadata: { ...metadata, page: String(pageNum) },
        })
      );
    }
  }

  if (docs.length === 0) {
    throw new Error("No readable text could be extracted from this PDF.");
  }
  return docs;
}

// extracts text from an uploaded file and converts it into LangChain Document objects.
async function loadDocumentsFromBuffer(
  buffer: Buffer,
  documentType: DocumentType,
  metadata: Record<string, string>
): Promise<Document[]> {
  if (documentType === "txt" || documentType === "md") {
    return loadUtf8Text(
      buffer,
      metadata,
      documentType === "md"
        ? "The markdown file is empty."
        : "The text file is empty."
    );
  }

  if (documentType === "csv") {
    return loadCsvDocuments(buffer, metadata);
  }

  if (documentType === "docx") {
    return loadDocxDocuments(buffer, metadata);
  }

  return loadPdfDocuments(buffer, metadata);
}

/* Split -> embed -> store in Pinecone */
export async function ingestDocument(args: {
  buffer: Buffer;
  documentType: DocumentType;
  ownerId: string;
  documentId: string;
  documentName: string;
  config: AppConfig;
}): Promise<number> {
  const metadata = {
    owner_id: args.ownerId,
    document_id: args.documentId,
    document_name: args.documentName,
  };

  //loading
  const documents = await loadDocumentsFromBuffer(
    args.buffer,
    args.documentType,
    metadata
  );

  //text splitting
  const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: args.config.INGESTION_CHUNK_SIZE,
    chunkOverlap: args.config.INGESTION_CHUNK_OVERLAP,
  });
  const chunks = await textSplitter.splitDocuments(documents);

  //embedding
  const embeddings = createEmbeddings(args.config);
  const pineconeIndex = await getPineconeIndex(args.config);

  //storing in pinecone
  await PineconeStore.fromDocuments(chunks, embeddings, {
    pineconeIndex,
    maxConcurrency: 5,
  });

  console.log("documents ingested successfully");
  console.log(chunks.length, 'chunks length');
  return chunks.length;
}
