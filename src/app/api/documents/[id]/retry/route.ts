import { requireUserFromRequest } from "@/lib/server/auth";
import { scheduleDocumentProcessing, toDocumentSummary } from "@/lib/server/documents";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import { store } from "@/lib/server/store";

type Params = { params: Promise<{ id: string }> };

/** Mock-only: re-run processing for a failed document. */
export async function POST(req: Request, { params }: Params) {
  try {
    const user = requireUserFromRequest(req);
    const { id } = await params;
    const doc = store.documents.get(id);
    if (!doc || doc.ownerId !== user.id) {
      return errorResponse("Document not found.", 404);
    }
    if (doc.status !== "failed") {
      return errorResponse("Only failed documents can be retried.", 400);
    }

    const version =
      (doc.activeVersionId && store.versions.get(doc.activeVersionId)) ||
      [...store.versions.values()].find((v) => v.documentId === doc.id);
    if (!version) {
      return errorResponse("No version found for this document.", 400);
    }

    doc.status = "processing";
    doc.processingStage = "extracting";
    doc.error = null;
    doc.updatedAt = new Date();

    scheduleDocumentProcessing(doc.id, version.id);

    return json({ document: toDocumentSummary(doc, version) });
  } catch (err) {
    return handleRouteError(err);
  }
}