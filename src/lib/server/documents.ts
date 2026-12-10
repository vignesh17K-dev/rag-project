import {
  addMessage,
  getOrCreateChat,
  store,
  type StoredDocument,
  type StoredVersion,
} from "./store";

const MAX_BYTES = 10 * 1024 * 1024;

export function assertFileAllowed(file: File): void {
  if (file.size > MAX_BYTES) {
    throw new FileValidationError("File must be 10 MB or smaller.");
  }
  const name = file.name.toLowerCase();
  const isPdf = name.endsWith(".pdf") || file.type === "application/pdf";
  const isTxt =
    name.endsWith(".txt") ||
    file.type === "text/plain" ||
    file.type === "";
  if (!isPdf && !isTxt) {
    throw new FileValidationError("Only PDF and TXT files are supported.");
  }
}

export class FileValidationError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
    this.name = "FileValidationError";
  }
}

export async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  return Buffer.from(buf).toString("base64");
}

export async function readTextFromFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".txt") || file.type === "text/plain") {
    return file.text();
  }
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf.slice(0, 8));
  const header = String.fromCharCode(...bytes);
  if (!header.startsWith("%PDF")) {
    throw new FileValidationError("Invalid PDF file.");
  }
  return `Sample extracted content for ${file.name}. Refund requests must be submitted within 30 days of purchase. Contact support at help@docnest.example.`;
}

export function scheduleDocumentProcessing(
  documentId: string,
  versionId: string,
  options: { fail?: boolean; isReplace?: boolean } = {}
): void {
  const doc = store.documents.get(documentId);
  if (!doc) return;

  doc.processingStage = "extracting";
  doc.updatedAt = new Date();

  setTimeout(() => {
    const d = store.documents.get(documentId);
    if (!d || d.status === "failed") return;
    if (d.status !== "processing" && d.status !== "updating") return;
    d.processingStage = "indexing";
    d.updatedAt = new Date();
  }, 1200);

  setTimeout(() => {
    const d = store.documents.get(documentId);
    const version = store.versions.get(versionId);
    if (!d || !version) return;
    if (d.status !== "processing" && d.status !== "updating") return;

    if (options.fail || d.originalName.toLowerCase().includes("fail")) {
      d.status = "failed";
      d.processingStage = null;
      d.error = "Processing failed. Try again with a different file.";
      d.updatedAt = new Date();
      return;
    }

    d.status = "ready";
    d.processingStage = null;
    d.activeVersionId = versionId;
    d.error = null;
    d.updatedAt = new Date();

    if (options.isReplace) {
      const chat = getOrCreateChat(d.ownerId);
      chat.contextEpoch += 1;
      markMessagesPreviousVersion(chat.id, chat.contextEpoch - 1);
      addMessage({
        id: crypto.randomUUID(),
        chatId: chat.id,
        ownerId: d.ownerId,
        role: "system",
        content: "Document updated. New answers use the latest version.",
        sources: [],
        documentVersionId: versionId,
        contextEpoch: chat.contextEpoch,
        createdAt: new Date(),
      });
    }
  }, 2800);
}

function markMessagesPreviousVersion(chatId: string, epoch: number): void {
  const ids = store.messagesByChat.get(chatId) ?? [];
  for (const id of ids) {
    const msg = store.messages.get(id);
    if (!msg || msg.role === "system") continue;
    if (msg.contextEpoch < epoch) {
      msg.label = "previous_version";
    }
  }
}

export function fixtureKeyForVersion(versionNumber: number): string {
  return versionNumber >= 2 ? "policy-v2" : "policy-v1";
}

export function fileTypeFromName(originalName: string): "PDF" | "TXT" {
  return originalName.toLowerCase().endsWith(".pdf") ? "PDF" : "TXT";
}

export function toDocumentSummary(
  doc: StoredDocument,
  version: StoredVersion | null
) {
  return {
    id: doc.id,
    originalName: doc.originalName,
    fileType: fileTypeFromName(doc.originalName),
    mimeType: doc.mimeType,
    size: doc.size,
    status: doc.status,
    processingStage: doc.processingStage,
    activeVersionId: doc.activeVersionId,
    versionNumber: version?.versionNumber ?? 1,
    error: doc.error,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function getActiveVersion(doc: StoredDocument): StoredVersion | null {
  if (!doc.activeVersionId) return null;
  return store.versions.get(doc.activeVersionId) ?? null;
}

export function purgeDocumentDerivedMessages(chatId: string): void {
  const ids = store.messagesByChat.get(chatId) ?? [];
  const kept: string[] = [];
  for (const id of ids) {
    const msg = store.messages.get(id);
    if (!msg) continue;
    if (msg.role === "assistant" && msg.sources.length > 0) {
      store.messages.delete(id);
      continue;
    }
    if (msg.role === "assistant" || msg.role === "user") {
      store.messages.delete(id);
      continue;
    }
    kept.push(id);
  }
  store.messagesByChat.set(chatId, kept);
}