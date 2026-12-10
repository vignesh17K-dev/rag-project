import type { ChatDocumentMeta } from "@/lib/api/types";
import { getActiveVersion } from "./documents";
import { getOrCreateChat, store, type StoredChat, type StoredDocument } from "./store";

export function getSelectedDocuments(
  ownerId: string,
  chat: StoredChat
): StoredDocument[] {
  const docs: StoredDocument[] = [];
  for (const id of chat.documentIds) {
    const doc = store.documents.get(id);
    if (doc && doc.ownerId === ownerId) {
      docs.push(doc);
    }
  }
  return docs;
}

export function toChatDocumentMeta(doc: StoredDocument): ChatDocumentMeta {
  const version = getActiveVersion(doc);
  return {
    id: doc.id,
    originalName: doc.originalName,
    status: doc.status,
    versionId: doc.activeVersionId,
    versionNumber: version?.versionNumber ?? 1,
  };
}

export function resolveChatBlockReason(
  documents: StoredDocument[]
): string | null {
  if (documents.length === 0) {
    return "Select ready documents on the Documents page to start chatting.";
  }
  const notReady = documents.find((d) => d.status !== "ready");
  if (notReady) {
    if (notReady.status === "processing") {
      return "A selected document is still processing.";
    }
    if (notReady.status === "updating") {
      return "A selected document is being updated. Questions are paused.";
    }
    if (notReady.status === "failed") {
      return "A selected document failed processing. Fix or remove it from selection.";
    }
  }
  return null;
}

export function getChatContext(ownerId: string) {
  const chat = getOrCreateChat(ownerId);
  const documents = getSelectedDocuments(ownerId, chat);
  return { chat, documents };
}