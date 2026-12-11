import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { ChatOllama } from "@langchain/ollama";
import { randomBytes } from "node:crypto";
import type { AppConfig } from "../../config.js";
import { retrieve, type RetrievedChunk } from "./retrieve.js";

export type SourceCitation = {
  citationId: string;
  documentId: string;
  versionId: string;
  chunkId: string;
  documentName: string;
  page: number | null;
  excerpt: string;
};

export type AnswerResult = {
  answer: string;
  sources: SourceCitation[];
};

const NO_CONTEXT_ANSWER =
  "I couldn't find relevant content in the selected documents for that question.";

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

function truncateExcerpt(text: string, max = 240): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function chunksToSources(chunks: RetrievedChunk[]): SourceCitation[] {
  return chunks.map((chunk, index) => {
    const meta = chunk.metadata;
    return {
      citationId: `cite_${randomBytes(6).toString("hex")}_${index}`,
      documentId: metaString(meta, "document_id"),
      versionId: "",
      chunkId: "",
      documentName: metaString(meta, "document_name") || "Document",
      page: metaPage(meta),
      excerpt: truncateExcerpt(chunk.text),
    };
  });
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

export async function answerQuestion(args: {
  question: string;
  ownerId: string;
  documentIds: string[];
  config: AppConfig;
}): Promise<AnswerResult> {
  const chunks = await retrieve({
    query: args.question,
    ownerId: args.ownerId,
    documentIds: args.documentIds,
    config: args.config,
    k: args.config.RAG_TOP_K,
  });

  if (chunks.length === 0) {
    return { answer: NO_CONTEXT_ANSWER, sources: [] };
  }

  const sources = chunksToSources(chunks);
  const context = buildContextBlock(chunks);

  const llm = new ChatOllama({
    model: args.config.OLLAMA_CHAT_MODEL,
    baseUrl: args.config.OLLAMA_BASE_URL,
    temperature: 0,
  });

  const response = await llm.invoke([
    new SystemMessage(
      [
        "You are DocNest, a helpful assistant that answers questions using only the provided document context.",
        "If the context does not contain enough information, say you do not know based on the selected documents.",
        "Be concise and clear. Do not invent facts that are not in the context.",
      ].join(" ")
    ),
    new HumanMessage(
      `Context:\n${context}\n\nQuestion: ${args.question}\n\nAnswer:`
    ),
  ]);

  const content = response.content;
  const answer =
    typeof content === "string"
      ? content.trim()
      : Array.isArray(content)
        ? content
            .map((part) =>
              typeof part === "string"
                ? part
                : "text" in part && typeof part.text === "string"
                  ? part.text
                  : ""
            )
            .join("")
            .trim()
        : String(content).trim();

  return {
    answer: answer || NO_CONTEXT_ANSWER,
    sources,
  };
}
