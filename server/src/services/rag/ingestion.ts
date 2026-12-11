import { Document } from "@langchain/core/documents";
import { PineconeStore } from "@langchain/pinecone";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { AppConfig } from "../../config.js";
import { createEmbeddings, getPineconeIndex } from "./createStore.js";

async function loadDocumentsFromBuffer(
  buffer: Buffer,
  documentType: "pdf" | "txt",
  metadata: Record<string, string>
): Promise<Document[]> {
  if (documentType === "txt") {
    const text = buffer.toString("utf8").trim();
    if (!text) {
      throw new Error("The text file is empty.");
    }
    return [new Document({ pageContent: text, metadata })];
  }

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

/**
 * Split → embed → store in Pinecone .
 */
export async function ingestDocument(args: {
  buffer: Buffer;
  documentType: "pdf" | "txt";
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

  debugger;
  console.log("documents ingested successfully");
  return chunks.length;
}
