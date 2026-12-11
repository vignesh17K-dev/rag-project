import { randomBytes } from "node:crypto";

const DOCUMENT_ID_RE = /^doc_[A-Za-z0-9_-]{8,64}$/;

export function generateDocumentId(): string {
  return `doc_${randomBytes(12).toString("base64url")}`;
}

export function isValidDocumentId(id: string): boolean {
  return DOCUMENT_ID_RE.test(id);
}