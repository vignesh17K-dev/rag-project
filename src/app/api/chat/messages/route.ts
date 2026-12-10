import type { ChatMessage, ChatMessagesResponse } from "@/lib/api/types";
import { requireUserFromRequest } from "@/lib/server/auth";
import {
  getChatContext,
  resolveChatBlockReason,
  toChatDocumentMeta,
} from "@/lib/server/chat";
import { getActiveVersion } from "@/lib/server/documents";
import { errorResponse, handleRouteError, json } from "@/lib/server/http";
import { generateMockAnswerAcrossDocuments } from "@/lib/server/rag";
import { addMessage, listChatMessageIds, store } from "@/lib/server/store";
import { z } from "zod";

const askSchema = z.object({
  question: z.string().trim().min(1, "Question is required").max(4000),
});

function toChatMessage(id: string): ChatMessage | null {
  const msg = store.messages.get(id);
  if (!msg) return null;
  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    sources: msg.sources.length ? msg.sources : undefined,
    label: msg.label,
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function GET(req: Request) {
  try {
    const user = requireUserFromRequest(req);
    const { chat, documents } = getChatContext(user.id);

    const ids = listChatMessageIds(chat.id);
    const messages = ids
      .map(toChatMessage)
      .filter((m): m is ChatMessage => Boolean(m));

    const blockReason = resolveChatBlockReason(documents);
    const body: ChatMessagesResponse = {
      messages,
      documents: documents.map(toChatDocumentMeta),
      chatBlocked: Boolean(blockReason),
      blockReason,
    };
    return json(body);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = requireUserFromRequest(req);
    const body = await req.json();
    const parsed = askSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse("Validation failed", 400, parsed.error.flatten());
    }

    const { chat, documents } = getChatContext(user.id);
    const blockReason = resolveChatBlockReason(documents);
    if (blockReason) {
      return errorResponse(blockReason, 400);
    }

    const pairs = documents
      .map((doc) => {
        const version = getActiveVersion(doc);
        return version ? { document: doc, version } : null;
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (pairs.length === 0) {
      return errorResponse("No ready documents selected for chat.", 400);
    }

    const question = parsed.data.question;
    const userMessageId = crypto.randomUUID();
    const now = new Date();
    const primaryVersion = pairs[0].version;

    addMessage({
      id: userMessageId,
      chatId: chat.id,
      ownerId: user.id,
      role: "user",
      content: question,
      sources: [],
      documentVersionId: primaryVersion.id,
      contextEpoch: chat.contextEpoch,
      createdAt: now,
    });

    const { answer, sources } = generateMockAnswerAcrossDocuments(
      question,
      pairs
    );

    const matchedVersionId =
      sources[0]?.versionId ?? primaryVersion.id;

    const assistantMessageId = crypto.randomUUID();
    addMessage({
      id: assistantMessageId,
      chatId: chat.id,
      ownerId: user.id,
      role: "assistant",
      content: answer,
      sources,
      documentVersionId: matchedVersionId,
      contextEpoch: chat.contextEpoch,
      createdAt: new Date(now.getTime() + 1),
    });

    const assistant = toChatMessage(assistantMessageId)!;
    return json({
      answer,
      sources,
      message: assistant,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}