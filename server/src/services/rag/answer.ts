import {
  AIMessage,
  type BaseMessage,
  HumanMessage,
} from "@langchain/core/messages";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { ChatOllama } from "@langchain/ollama";
import type { AppConfig } from "../../config.js";
import { retrieve, type RetrievedChunk } from "./retrieve.js";

export type ChatHistoryTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AnswerResult = {
  answer: string;
};

const NO_CONTEXT_ANSWER =
  "I couldn't find relevant content in the selected documents for that question.";

const ACK_ANSWER = "You're welcome! Ask another question anytime.";

// adding this cause using an weak model
const ACK_WORDS = new Set([
  "ok",
  "okay",
  "k",
  "thanks",
  "thank",
  "you",
  "thx",
  "ty",
  "got",
  "it",
  "cool",
  "great",
  "nice",
  "perfect",
  "awesome",
  "sounds",
  "good",
  "all",
  "appreciate",
  "cheers",
  "bye",
  "goodbye",
  "see",
  "np",
  "no",
  "problem",
  "sure",
  "yep",
  "yeah",
  "yes",
  "alright",
  "much",
]);

const promptTemplate = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You are a documentation assistant.
Answer questions based on the following context.
If the context does not contain enough information, say you do not know based on the selected documents.
Do not invent facts that are not in the context.
Give thorough, well-structured answers when the context supports it.

Context:
{context}`,
  ],
  new MessagesPlaceholder("chat_history"),
  ["human", "{question}"],
]);

export function isConversationalAck(question: string): boolean {
  const normalized = question.trim().toLowerCase().replace(/[.!,?]+/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length > 80) return false;
  const words = normalized.split(" ");
  if (words.length === 0 || words.length > 6) return false;
  return words.every((w) => ACK_WORDS.has(w));
}

function metaString(meta: Record<string, unknown>, key: string): string {
  const value = meta[key];
  return typeof value === "string" ? value : "";
}

function metaPage(meta: Record<string, unknown>): number | null {
  const raw = meta.page;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function buildContextBlock(chunks: RetrievedChunk[]): string {
  return chunks
    .map((chunk, i) => {
      const name = metaString(chunk.metadata, "document_name") || "Document";
      const page = metaPage(chunk.metadata);
      const loc = page != null ? ` (page ${page})` : "";
      return `[${i + 1}] ${name}${loc}\n${chunk.text}`;
    })
    .join("\n\n");
}

function messageContentToText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        typeof part === "string"
          ? part
          : part &&
              typeof part === "object" &&
              "text" in part &&
              typeof (part as { text: unknown }).text === "string"
            ? (part as { text: string }).text
            : ""
      )
      .join("");
  }
  return content == null ? "" : String(content);
}

function historyToMessages(history: ChatHistoryTurn[]): BaseMessage[] {
  return history.map((turn) =>
    turn.role === "user"
      ? new HumanMessage(turn.content)
      : new AIMessage(turn.content)
  );
}

async function buildLlmMessages(args: {
  question: string;
  context: string;
  history: ChatHistoryTurn[];
}): Promise<BaseMessage[]> {
  return promptTemplate.formatMessages({
    context: args.context,
    chat_history: historyToMessages(args.history),
    question: args.question,
  });
}

function createChatModel(config: AppConfig) {
  return new ChatOllama({
    model: config.OLLAMA_CHAT_MODEL,
    baseUrl: config.OLLAMA_BASE_URL,
    temperature: 0,
    numPredict: config.OLLAMA_NUM_PREDICT,
  });
}

async function prepareAnswer(args: {
  question: string;
  ownerId: string;
  documentIds: string[];
  history?: ChatHistoryTurn[];
  config: AppConfig;
}) {
  if (isConversationalAck(args.question)) {
    return { kind: "ack" as const, answer: ACK_ANSWER };
  }

  const history = args.history ?? [];
  const chunks = await retrieve({
    query: args.question,
    ownerId: args.ownerId,
    documentIds: args.documentIds,
    config: args.config,
    k: args.config.RAG_TOP_K,
  });

  if (chunks.length === 0) {
    return { kind: "empty" as const };
  }

  const context = buildContextBlock(chunks);
  const messages = await buildLlmMessages({
    question: args.question,
    context,
    history,
  });
  return { kind: "ready" as const, messages };
}

/** Non-streaming helper (tests / fallback). */
export async function answerQuestion(args: {
  question: string;
  ownerId: string;
  documentIds: string[];
  history?: ChatHistoryTurn[];
  config: AppConfig;
}): Promise<AnswerResult> {
  const prepared = await prepareAnswer(args);
  if (prepared.kind === "ack") {
    return { answer: prepared.answer };
  }
  if (prepared.kind === "empty") {
    return { answer: NO_CONTEXT_ANSWER };
  }

  const llm = createChatModel(args.config);
  const response = await llm.invoke(prepared.messages);
  const answer = messageContentToText(response.content).trim();
  return { answer: answer || NO_CONTEXT_ANSWER };
}

/**
 * Yields text tokens from ChatOllama. If no context is found, yields the
 * fixed no-context answer once. Acknowledgments skip retrieval.
 */
export async function* streamAnswer(args: {
  question: string;
  ownerId: string;
  documentIds: string[];
  history?: ChatHistoryTurn[];
  config: AppConfig;
}): AsyncGenerator<string, string, void> {
  const prepared = await prepareAnswer(args);
  if (prepared.kind === "ack") {
    yield prepared.answer;
    return prepared.answer;
  }
  if (prepared.kind === "empty") {
    yield NO_CONTEXT_ANSWER;
    return NO_CONTEXT_ANSWER;
  }

  const llm = createChatModel(args.config);
  let full = "";
  const stream = await llm.stream(prepared.messages);
  for await (const chunk of stream) {
    const text = messageContentToText(chunk.content);
    if (!text) continue;
    full += text;
    yield text;
  }

  const answer = full.trim() || NO_CONTEXT_ANSWER;
  if (!full.trim()) {
    yield NO_CONTEXT_ANSWER;
  }
  return answer;
}
