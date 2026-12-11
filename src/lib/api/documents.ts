/**
 * Frontend → backend documents (Express via same-origin `/api` + Next rewrite).
 */
import { apiClient } from "@/lib/api/client";
import type {
  DocumentDeleteResponse,
  DocumentResponse,
  DocumentsListResponse,
} from "@/lib/api/types";

function uploadFormData(file: File): FormData {
  const form = new FormData();
  form.set("file", file);
  return form;
}

export const documentsApi = {
  list_documents: () => apiClient.get<DocumentsListResponse>("/api/documents"),

  get_document_details: (id: string) =>
    apiClient.get<DocumentResponse>(`/api/documents_details/${id}`),

  upload_document: (file: File) =>
    apiClient.postForm<DocumentResponse>("/api/documents", uploadFormData(file)),

  upload_replace_document: (id: string, file: File) =>
    apiClient.put<DocumentResponse>(
      `/api/documents/${id}/content`,
      uploadFormData(file)
    ),

  delete_document: (id: string) =>
    apiClient.delete<DocumentDeleteResponse>(`/api/documents/${id}`),

  /** Same-origin path for iframe / links (session cookie on navigation). */
  fileUrl: (id: string, options?: { download?: boolean }) => {
    const base = `/api/documents_file/${id}`;
    debugger;
    if (options?.download) {
      return `${base}?download=true`;
    }
    return base;
  },

  /** Fetch file bytes as text (TXT preview). */
  fetchFileText: async (id: string): Promise<string> => {
    const res = await fetch(documentsApi.fileUrl(id), {
      credentials: "include",
    });
    if (!res.ok) {
      throw new Error("Could not load file.");
    }
    return res.text();
  },
};