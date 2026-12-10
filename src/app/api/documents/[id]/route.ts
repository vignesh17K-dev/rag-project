import { requireUserFromRequest } from "@/lib/server/auth";
import {
  purgeDocumentDerivedMessages,
  toDocumentSummary,
} from "@/lib/server/documents";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import {
  addMessage,
  getOrCreateChat,
  removeOwnerDocument,
  store,
} from "@/lib/server/store";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  try {
    const user = requireUserFromRequest(req);
    const { id } = await params;
    const doc = store.documents.get(id);
    if (!doc || doc.ownerId !== user.id) {
      return errorResponse("Document not found.", 404);
    }
    const version = doc.activeVersionId
      ? store.versions.get(doc.activeVersionId)
      : [...store.versions.values()].find((v) => v.documentId === doc.id);
    return json({ document: toDocumentSummary(doc, version ?? null) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: Request, { params }: Params) {
  try {
    const user = requireUserFromRequest(req);
    const { id } = await params;
    const doc = store.documents.get(id);
    if (!doc || doc.ownerId !== user.id) {
      return errorResponse("Document not found.", 404);
    }

    for (const [versionId, version] of store.versions) {
      if (version.documentId === id) {
        store.versions.delete(versionId);
      }
    }

    store.documents.delete(id);
    removeOwnerDocument(user.id, id);

    const chat = getOrCreateChat(user.id);
    chat.documentIds = chat.documentIds.filter((docId) => docId !== id);

    if (chat.documentIds.length === 0) {
      chat.contextEpoch += 1;
      purgeDocumentDerivedMessages(chat.id);
      addMessage({
        id: crypto.randomUUID(),
        chatId: chat.id,
        ownerId: user.id,
        role: "system",
        content: "Document deleted. Upload a document to continue.",
        sources: [],
        documentVersionId: null,
        contextEpoch: chat.contextEpoch,
        createdAt: new Date(),
      });
    }

    return json({ success: true });
  } catch (err) {
    return handleRouteError(err);
  }
}