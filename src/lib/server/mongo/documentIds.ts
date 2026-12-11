import { randomBytes } from "node:crypto";

const DOCUMENT_ID_RE = /^doc_[A-Za-z0-9_-]{8,64}$/;
const CHAT_ID_RE = /^chat_[A-Za-z0-9_-]{8,64}$/;
const MESSAGE_ID_RE = /^msg_[A-Za-z0-9_-]{8,64}$/;

export function generateDocumentId(): string {
  return `doc_${randomBytes(12).toString("base64url")}`;
}

export function isValidDocumentId(id: string): boolean {
  return DOCUMENT_ID_RE.test(id);
}

export function generateChatId(): string {
  return `chat_${randomBytes(12).toString("base64url")}`;
}

export function isValidChatId(id: string): boolean {
  return CHAT_ID_RE.test(id);
}

export function generateMessageId(): string {
  return `msg_${randomBytes(12).toString("base64url")}`;
}

export function isValidMessageId(id: string): boolean {
  return MESSAGE_ID_RE.test(id);
}