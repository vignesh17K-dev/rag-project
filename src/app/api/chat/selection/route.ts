import { requireUserFromRequest } from "@/lib/server/auth";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import { getDocumentIfOwned, getOrCreateChat } from "@/lib/server/store";
import { z } from "zod";

const selectionSchema = z.object({
  documentIds: z.array(z.string().uuid()),
});

export async function PUT(req: Request) {
  try {
    const user = requireUserFromRequest(req);
    const body = await req.json();
    const parsed = selectionSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const documentIds: string[] = [];
    for (const id of parsed.data.documentIds) {
      const doc = getDocumentIfOwned(id, user.id);
      if (!doc) {
        return errorResponse(`Document not found: ${id}`, 404);
      }
      if (doc.status !== "ready") {
        return errorResponse(
          `Only ready documents can be selected for chat: ${doc.originalName}`,
          400
        );
      }
      if (!documentIds.includes(id)) {
        documentIds.push(id);
      }
    }

    const chat = getOrCreateChat(user.id);
    chat.documentIds = documentIds;

    return json({ documentIds: chat.documentIds });
  } catch (err) {
    return handleRouteError(err);
  }
}