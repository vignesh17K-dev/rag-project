import type { StoredDocument, StoredVersion } from "./store";
import { store } from "./store";

export function resolveDocumentVersion(
  doc: StoredDocument
): StoredVersion | null {
  if (doc.activeVersionId) {
    const v = store.versions.get(doc.activeVersionId);
    if (v) return v;
  }
  const versions = [...store.versions.values()]
    .filter((v) => v.documentId === doc.id)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return versions[0] ?? null;
}

export function versionFileBytes(version: StoredVersion): Buffer | null {
  if (version.fileBase64) {
    return Buffer.from(version.fileBase64, "base64");
  }
  return null;
}

export function inlineFilename(name: string): string {
  return name.replace(/[^\w.\-() ]+/g, "_");
}