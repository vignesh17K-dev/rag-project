import { requireUserFromRequest } from "@/lib/server/auth";
import {
  inlineFilename,
  resolveDocumentVersion,
  versionFileBytes,
} from "@/lib/server/document-file";
import { fileTypeFromName } from "@/lib/server/documents";
import { errorResponse, handleRouteError } from "@/lib/server/http";
import { store } from "@/lib/server/store";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  try {
    const user = requireUserFromRequest(req);
    const { id } = await params;
    const doc = store.documents.get(id);
    if (!doc || doc.ownerId !== user.id) {
      return errorResponse("Document not found.", 404);
    }

    const version = resolveDocumentVersion(doc);
    if (!version) {
      return errorResponse("No file content for this document.", 404);
    }

    let body: Buffer | string;
    let contentType = doc.mimeType || "application/octet-stream";

    const fromStore = versionFileBytes(version);
    if (fromStore && fromStore.length > 0) {
      body = fromStore;
    } else if (fileTypeFromName(doc.originalName) === "TXT") {
      body = version.textContent;
      contentType = "text/plain; charset=utf-8";
    } else {
      return errorResponse(
        "File preview is not available. Re-upload this document to enable viewing.",
        404
      );
    }

    const filename = inlineFilename(doc.originalName);
    const headers = new Headers({
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    });

    const payload =
      typeof body === "string" ? body : new Uint8Array(body);

    return new Response(payload, { status: 200, headers });
  } catch (err) {
    return handleRouteError(err);
  }
}