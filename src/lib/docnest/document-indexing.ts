import { documentsApi } from "@/lib/api/documents";
import type { Document } from "@/lib/api/types";
import { toast } from "sonner";

const TERMINAL = new Set(["ready", "failed"]);

/**
 * Poll until indexing leaves `processing`, then toast indexed / failed.
 */
export async function watchDocumentIndexing(
  documentId: string,
  options?: {
    uploadedToast?: boolean;
    /** Defaults to "uploaded" */
    uploadedVerb?: "uploaded" | "replaced";
    name?: string;
  }
): Promise<Document> {
  const name = options?.name;
  const verb = options?.uploadedVerb ?? "uploaded";
  if (options?.uploadedToast !== false) {
    toast.success(name ? `${name} ${verb}.` : `Document ${verb}.`, {
      description: "Indexing in the vector store…",
    });
  }

  const started = Date.now();
  const timeoutMs = 5 * 60 * 1000;
  let delayMs = 800;

  while (Date.now() - started < timeoutMs) {
    await new Promise((r) => setTimeout(r, delayMs));
    delayMs = Math.min(delayMs * 1.4, 4000);

    const res = await documentsApi.get_document_details(documentId);
    const doc = res.document;
    if (!TERMINAL.has(doc.status)) continue;

    if (doc.status === "ready") {
      toast.success(
        doc.name ? `${doc.name} indexed.` : "Document indexed.",
        { description: "Ready to use in chat." }
      );
    } else {
      toast.error(
        doc.error?.message ??
          (doc.name
            ? `${doc.name} indexing failed.`
            : "Document indexing failed.")
      );
    }
    return doc;
  }

  toast.error(
    name
      ? `${name} is still indexing. Refresh later.`
      : "Indexing is taking longer than expected. Refresh later."
  );
  const last = await documentsApi.get_document_details(documentId);
  return last.document;
}
