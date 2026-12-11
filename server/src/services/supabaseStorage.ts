import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "../config.js";
import type { DocumentType } from "../lib/documentFiles.js";
import { ApiError } from "../middleware/errors.js";

function extensionForType(documentType: DocumentType): string {
  return documentType === "pdf" ? "pdf" : "txt";
}

export function buildStoragePath(
  userId: string,
  documentId: string,
  documentType: DocumentType
): string {
  const ext = extensionForType(documentType);
  return `${userId}/${documentId}/original.${ext}`;
}

export function createSupabaseStorage(config: AppConfig) {
  const client: SupabaseClient = createClient(
    config.SUPABASE_URL,
    config.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const bucket = config.SUPABASE_DOCUMENTS_BUCKET;

  async function uploadDocumentObject(args: {
    userId: string;
    documentId: string;
    buffer: Buffer;
    documentType: DocumentType;
    mimeType: string;
    upsert?: boolean;
  }): Promise<{ storagePath: string }> {
    const storagePath = buildStoragePath(
      args.userId,
      args.documentId,
      args.documentType
    );

    const { error } = await client.storage.from(bucket).upload(storagePath, args.buffer, {
      contentType: args.mimeType,
      upsert: args.upsert ?? false,
    });

    if (error) {
      console.error("Supabase upload failed:", error.message);
      throw new ApiError(
        503,
        "STORAGE_UNAVAILABLE",
        "File storage is temporarily unavailable."
      );
    }

    return { storagePath };
  }

  async function downloadObject(storagePath: string): Promise<{
    data: Blob;
    contentType: string | null;
  }> {
    const { data, error } = await client.storage.from(bucket).download(storagePath);

    if (error || !data) {
      console.error("Supabase download failed:", error?.message);
      throw new ApiError(
        503,
        "STORAGE_UNAVAILABLE",
        "File storage is temporarily unavailable."
      );
    }

    return { data, contentType: data.type || null };
  }

  async function removePaths(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const unique = [...new Set(paths)];
    const { error } = await client.storage.from(bucket).remove(unique);
    if (error) {
      console.error("Supabase remove failed:", error.message);
    }
  }

  return {
    bucket,
    uploadDocumentObject,
    downloadObject,
    removePaths,
  };
}

export type SupabaseStorage = ReturnType<typeof createSupabaseStorage>;