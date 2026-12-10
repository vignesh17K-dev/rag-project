import { requireUserFromRequest } from "@/lib/server/auth";
import {
  assertFileAllowed,
  fixtureKeyForVersion,
  fileToBase64,
  readTextFromFile,
  scheduleDocumentProcessing,
  toDocumentSummary,
  FileValidationError,
} from "@/lib/server/documents";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import { store } from "@/lib/server/store";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Params) {
  try {
    const user = requireUserFromRequest(req);
    const { id } = await params;
    const doc = store.documents.get(id);
    if (!doc || doc.ownerId !== user.id) {
      return errorResponse("Document not found.", 404);
    }

    if (doc.status === "processing" || doc.status === "updating") {
      return errorResponse("Document is already being updated.", 409);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return errorResponse("A file is required.", 400);
    }

    try {
      assertFileAllowed(file);
    } catch (e) {
      if (e instanceof FileValidationError) {
        return errorResponse(e.message, e.status);
      }
      throw e;
    }

    const [textContent, fileBase64] = await Promise.all([
      readTextFromFile(file),
      fileToBase64(file),
    ]);
    const previousVersion = doc.activeVersionId
      ? store.versions.get(doc.activeVersionId)
      : [...store.versions.values()].find((v) => v.documentId === doc.id);
    const versionNumber = (previousVersion?.versionNumber ?? 0) + 1;
    const versionId = crypto.randomUUID();
    const now = new Date();

    const version = {
      id: versionId,
      documentId: doc.id,
      ownerId: user.id,
      versionNumber,
      fixtureKey: fixtureKeyForVersion(versionNumber),
      textContent,
      fileBase64,
      createdAt: now,
    };

    store.versions.set(versionId, version);

    doc.originalName = file.name;
    doc.mimeType = file.type || doc.mimeType;
    doc.size = file.size;
    doc.status = "updating";
    doc.processingStage = "extracting";
    doc.activeVersionId = null;
    doc.error = null;
    doc.updatedAt = now;

    scheduleDocumentProcessing(doc.id, versionId, { isReplace: true });

    return json({ document: toDocumentSummary(doc, version) });
  } catch (err) {
    return handleRouteError(err);
  }
}