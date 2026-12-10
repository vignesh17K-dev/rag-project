/**
 * Dev-only in-memory persistence. Restarts wipe all data.
 * Replace with MongoDB when the Express API is wired up.
 */

import type { ProcessingStage, SourceCitation } from "@/lib/api/types";

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
};

export type StoredSession = {
  userId: string;
  expiresAt: number;
};

export type StoredDocument = {
  id: string;
  ownerId: string;
  originalName: string;
  mimeType: string;
  size: number;
  status: "processing" | "ready" | "failed" | "updating";
  processingStage: ProcessingStage;
  activeVersionId: string | null;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type StoredVersion = {
  id: string;
  documentId: string;
  ownerId: string;
  versionNumber: number;
  fixtureKey: string;
  textContent: string;
  /** Base64-encoded upload bytes for in-app viewing (mock storage). */
  fileBase64: string | null;
  createdAt: Date;
};

export type StoredChat = {
  id: string;
  ownerId: string;
  documentIds: string[];
  contextEpoch: number;
  createdAt: Date;
};

export type StoredMessage = {
  id: string;
  chatId: string;
  ownerId: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: SourceCitation[];
  documentVersionId: string | null;
  contextEpoch: number;
  label?: "previous_version";
  createdAt: Date;
};

type Store = {
  users: Map<string, StoredUser>;
  usersByEmail: Map<string, string>;
  sessions: Map<string, StoredSession>;
  documents: Map<string, StoredDocument>;
  documentsByOwner: Map<string, string[]>;
  versions: Map<string, StoredVersion>;
  chats: Map<string, StoredChat>;
  chatsByOwner: Map<string, string>;
  messages: Map<string, StoredMessage>;
  messagesByChat: Map<string, string[]>;
};

declare global {
  var __docnestStore: Store | undefined;
}

function createStore(): Store {
  return {
    users: new Map(),
    usersByEmail: new Map(),
    sessions: new Map(),
    documents: new Map(),
    documentsByOwner: new Map(),
    versions: new Map(),
    chats: new Map(),
    chatsByOwner: new Map(),
    messages: new Map(),
    messagesByChat: new Map(),
  };
}

export const store: Store = globalThis.__docnestStore ?? createStore();

if (process.env.NODE_ENV !== "production") {
  globalThis.__docnestStore = store;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeChat(chat: StoredChat): StoredChat {
  if (!Array.isArray(chat.documentIds)) {
    const legacy = chat as StoredChat & { documentId?: string | null };
    chat.documentIds = legacy.documentId ? [legacy.documentId] : [];
  }
  return chat;
}

export function getOrCreateChat(ownerId: string): StoredChat {
  const existingId = store.chatsByOwner.get(ownerId);
  if (existingId) {
    const chat = store.chats.get(existingId);
    if (chat) return normalizeChat(chat);
  }

  const chat: StoredChat = {
    id: crypto.randomUUID(),
    ownerId,
    documentIds: [],
    contextEpoch: 1,
    createdAt: new Date(),
  };
  store.chats.set(chat.id, chat);
  store.chatsByOwner.set(ownerId, chat.id);
  store.messagesByChat.set(chat.id, []);
  return chat;
}

export function listChatMessageIds(chatId: string): string[] {
  return store.messagesByChat.get(chatId) ?? [];
}

export function addMessage(message: StoredMessage): void {
  store.messages.set(message.id, message);
  const ids = store.messagesByChat.get(message.chatId) ?? [];
  ids.push(message.id);
  store.messagesByChat.set(message.chatId, ids);
}

function ownerDocumentIds(ownerId: string): string[] {
  const raw = store.documentsByOwner.get(ownerId);
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return [raw as unknown as string];
}

export function listOwnerDocuments(ownerId: string): StoredDocument[] {
  const ids = ownerDocumentIds(ownerId);
  const docs: StoredDocument[] = [];
  for (const id of ids) {
    const doc = store.documents.get(id);
    if (doc) docs.push(doc);
  }
  return docs.sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
  );
}

export function addOwnerDocument(ownerId: string, documentId: string): void {
  const ids = ownerDocumentIds(ownerId);
  if (!ids.includes(documentId)) {
    ids.push(documentId);
    store.documentsByOwner.set(ownerId, ids);
  }
}

export function removeOwnerDocument(
  ownerId: string,
  documentId: string
): void {
  store.documentsByOwner.set(
    ownerId,
    ownerDocumentIds(ownerId).filter((id) => id !== documentId)
  );
}

export function getDocumentIfOwned(
  documentId: string,
  ownerId: string
): StoredDocument | null {
  const doc = store.documents.get(documentId);
  if (!doc || doc.ownerId !== ownerId) return null;
  return doc;
}