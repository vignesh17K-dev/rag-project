import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import {
  generateChatId,
  generateMessageId,
  isValidChatId,
  isValidDocumentId,
} from "../../../src/lib/server/mongo/documentIds.js";
import {
  ChatModel,
  type ChatMongo,
  toPublicChatMessage,
  toPublicChatSummary,
} from "../../../src/lib/server/mongo/models/Chat.js";
import { DocumentModel } from "../../../src/lib/server/mongo/models/Document.js";
import type { AppConfig } from "../config.js";
import { requireParam } from "../lib/params.js";
import { ApiError } from "../middleware/errors.js";
import {
  streamAnswer,
  type ChatHistoryTurn,
} from "../services/rag/answer.js";

function ownerObjectId(userId: string) {
  return new mongoose.Types.ObjectId(userId);
}

const DOCUMENTS_UPDATED_NOTICE =
  "Documents updated. Messages above were based on the previous document selection.";

function sameDocumentIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((id, i) => id === right[i]);
}

export function createChatController(config: AppConfig) {
  async function findOwnedChat(chatId: string, userId: string) {
    if (!isValidChatId(chatId)) {
      throw new ApiError(400, "INVALID_CHAT_ID", "The chat id is not valid.");
    }
    const chat = await ChatModel.findOne({
      chatId,
      ownerId: ownerObjectId(userId),
    });
    if (!chat) {
      throw new ApiError(404, "CHAT_NOT_FOUND", "Chat was not found.");
    }
    return chat;
  }

  async function resolveDocumentMetas(
    ownerId: string,
    documentIds: string[]
  ) {
    if (documentIds.length === 0) return [];
    const docs = await DocumentModel.find({
      ownerId: ownerObjectId(ownerId),
      documentId: { $in: documentIds },
      deletedAt: null,
    });
    const byId = new Map(docs.map((d) => [d.documentId, d]));
    return documentIds
      .map((id) => byId.get(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .map((d) => ({
        id: d.documentId,
        originalName: d.name,
        status: d.status,
        versionId: null as string | null,
        versionNumber: d.version ?? 1,
      }));
  }

  async function validateOwnedDocumentIds(
    ownerId: string,
    documentIds: string[]
  ): Promise<string[]> {
    const unique = [...new Set(documentIds)];
    for (const id of unique) {
      if (!isValidDocumentId(id)) {
        throw new ApiError(
          400,
          "INVALID_DOCUMENT_ID",
          `Invalid document id: ${id}`
        );
      }
    }
    if (unique.length === 0) return [];

    const docs = await DocumentModel.find({
      ownerId: ownerObjectId(ownerId),
      documentId: { $in: unique },
      deletedAt: null,
    });
    if (docs.length !== unique.length) {
      throw new ApiError(
        404,
        "DOCUMENT_NOT_FOUND",
        "One or more documents were not found."
      );
    }
    return unique;
  }

  function buildMessagesResponse(
    chat: ChatMongo,
    documents: Awaited<ReturnType<typeof resolveDocumentMetas>>
  ) {
    const readySelected = documents.filter((d) => d.status === "ready");
    const chatBlocked =
      documents.length === 0 || readySelected.length === 0;
    let blockReason: string | null = null;
    if (documents.length === 0) {
      blockReason = "Select at least one document to ask questions.";
    } else if (readySelected.length === 0) {
      blockReason =
        "Selected documents are not ready yet. Wait for indexing or pick ready docs.";
    }

    return {
      chat: toPublicChatSummary(chat),
      messages: chat.messages.map((m: ChatMongo["messages"][number]) =>
        toPublicChatMessage(m)
      ),
      documents,
      chatBlocked,
      blockReason,
    };
  }

  async function list_chats(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      // fetching all chats for the user
      const chats = await ChatModel.find({
        ownerId: ownerObjectId(userId),
      }).sort({ updatedAt: -1 });
      res.status(200).json({
        chats: chats.map((c) => toPublicChatSummary(c)),
        status: "success",
        message: "Chats fetched successfully.",
      });
    } catch (err) {
      next(err);
    }
  }

  async function create_chat(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const titleRaw =
        typeof req.body?.title === "string" ? req.body.title.trim() : "";
      const documentIdsRaw = Array.isArray(req.body?.documentIds)
        ? (req.body.documentIds as unknown[]).filter(
            (id): id is string => typeof id === "string"
          )
        : [];

      const documentIds = await validateOwnedDocumentIds(
        userId,
        documentIdsRaw
      );
      if (documentIds.length === 0) {
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "Select at least one document to create a chat."
        );
      }
      const title = titleRaw || "New chat";

      const chat = await ChatModel.create({
        chatId: generateChatId(),
        ownerId: ownerObjectId(userId),
        title,
        documentIds,
        messages: [],
      });

      res.status(201).json({
        chat: toPublicChatSummary(chat),
        status: "success",
        message: "Chat created successfully.",
      });
    } catch (err) {
      next(err);
    }
  }

  async function delete_chat(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const chatId = requireParam(req.params.chatId, "chatId");
      if (!isValidChatId(chatId)) {
        throw new ApiError(400, "INVALID_CHAT_ID", "The chat id is not valid.");
      }

      const deleted = await ChatModel.findOneAndDelete({
        chatId,
        ownerId: ownerObjectId(userId),
      });
      if (!deleted) {
        throw new ApiError(404, "CHAT_NOT_FOUND", "Chat was not found.");
      }

      res.status(200).json({
        id: chatId,
        status: "success",
        message: "Chat deleted successfully.",
      });
    } catch (err) {
      next(err);
    }
  }

  async function get_chat_messages(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const userId = req.user!.id;
      const chat = await findOwnedChat(
        requireParam(req.params.chatId, "chatId"),
        userId
      );
      const documents = await resolveDocumentMetas(userId, [
        ...chat.documentIds,
      ]);
      // Drop ids that no longer exist
      const existingIds = new Set(documents.map((d) => d.id));
      const pruned = chat.documentIds.filter((id: string) =>
        existingIds.has(id)
      );
      if (pruned.length !== chat.documentIds.length) {
        chat.documentIds = pruned;
        await chat.save();
      }

      res.status(200).json(buildMessagesResponse(chat, documents));
    } catch (err) {
      next(err);
    }
  }

  async function update_chat_selection(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const userId = req.user!.id;
      const chat = await findOwnedChat(
        requireParam(req.params.chatId, "chatId"),
        userId
      );
      const documentIdsRaw = Array.isArray(req.body?.documentIds)
        ? (req.body.documentIds as unknown[]).filter(
            (id): id is string => typeof id === "string"
          )
        : null;
      if (!documentIdsRaw) {
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "documentIds must be an array of strings."
        );
      }

      const nextIds = await validateOwnedDocumentIds(userId, documentIdsRaw);
      const selectionChanged = !sameDocumentIds(
        [...chat.documentIds],
        nextIds
      );
      const hadMessages = chat.messages.some(
        (m: ChatMongo["messages"][number]) => m.role !== "system"
      );

      chat.documentIds = nextIds;

      if (selectionChanged && hadMessages) {
        for (const message of chat.messages) {
          if (message.role === "system") continue;
          message.label = "previous_version";
        }
        chat.messages.push({
          id: generateMessageId(),
          role: "system",
          content: DOCUMENTS_UPDATED_NOTICE,
          createdAt: new Date(),
        });
      }

      await chat.save();

      const documents = await resolveDocumentMetas(userId, [
        ...chat.documentIds,
      ]);
      res.status(200).json(buildMessagesResponse(chat, documents));
    } catch (err) {
      next(err);
    }
  }

  //if document is updated remove don't pass previous messages to llm
  function buildHistory(chat: ChatMongo): ChatHistoryTurn[] {
    const turns: ChatHistoryTurn[] = [];
    for (const message of chat.messages) {
      if (message.role !== "user" && message.role !== "assistant") continue;
      if (message.label === "previous_version") continue;
      turns.push({ role: message.role, content: message.content });
    }
    return turns.slice(-10);
  }

  function writeSse(res: Response, payload: unknown) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  async function post_chat_message(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const userId = req.user!.id;
      const chat = await findOwnedChat(
        requireParam(req.params.chatId, "chatId"),
        userId
      );
      const question =
        typeof req.body?.question === "string" ? req.body.question.trim() : "";
      if (!question) {
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "question is required."
        );
      }

      const documents = await resolveDocumentMetas(userId, [
        ...chat.documentIds,
      ]);
      const readySelected = documents.filter((d) => d.status === "ready");
      if (documents.length === 0 || readySelected.length === 0) {
        throw new ApiError(
          409,
          "CHAT_BLOCKED",
          documents.length === 0
            ? "Select at least one document to ask questions."
            : "Selected documents are not ready yet."
        );
      }

      const history = buildHistory(chat);
      const now = new Date();
      const userMessage = {
        id: generateMessageId(),
        role: "user" as const,
        content: question,
        createdAt: now,
      };
      const assistantMessageId = generateMessageId();

      chat.messages.push(userMessage);
      if (chat.title === "New chat") {
        chat.title =
          question.length > 60 ? `${question.slice(0, 57)}...` : question;
      }
      await chat.save();

      res.status(200);
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      if (typeof (res as Response & { flushHeaders?: () => void }).flushHeaders ===
        "function") {
        (res as Response & { flushHeaders: () => void }).flushHeaders();
      }

      writeSse(res, {
        type: "meta",
        assistantMessageId,
        userMessageId: userMessage.id,
      });

      let fullAnswer = "";
      try {
        const stream = streamAnswer({
          question,
          ownerId: userId,
          documentIds: readySelected.map((d) => d.id),
          history,
          config,
        });

        for await (const token of stream) {
          fullAnswer += token;
          writeSse(res, { type: "token", text: token });
        }

        const answer = fullAnswer.trim();
        chat.messages.push({
          id: assistantMessageId,
          role: "assistant",
          content: answer,
          sources: [],
          createdAt: new Date(),
        });
        await chat.save();

        const savedAssistant = chat.messages[chat.messages.length - 1]!;
        writeSse(res, {
          type: "done",
          message: toPublicChatMessage(savedAssistant),
          answer,
          sources: [],
        });
        res.end();
      } catch (err) {
        console.error("RAG stream failed:", err);
        writeSse(res, {
          type: "error",
          message:
            err instanceof Error
              ? `Could not generate an answer: ${err.message.slice(0, 200)}`
              : "Could not generate an answer from the documents.",
        });
        res.end();
      }
    } catch (err) {
      next(err);
    }
  }

  return {
    list_chats,
    create_chat,
    delete_chat,
    get_chat_messages,
    update_chat_selection,
    post_chat_message,
  };
}