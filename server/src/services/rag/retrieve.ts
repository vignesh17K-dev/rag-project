/**
 * Query the indexed docs (similarity search).
 * Equivalent to store.similarity_search(query) in LangChain Python.
 */
import type { AppConfig } from "../../config.js";
import { createStore } from "./createStore.js";

export type RetrievedChunk = {
  text: string;
  metadata: Record<string, unknown>;
};

export async function retrieve(args: {
  query: string;
  config: AppConfig;
  k?: number;
  ownerId: string;
  documentIds: string[];
}): Promise<RetrievedChunk[]> {
  if (args.documentIds.length === 0) return [];

  const store = await createStore(args.config);

  const filter: Record<string, unknown> = {
    owner_id: args.ownerId,
    document_id: { $in: args.documentIds },
  };

  const docs = await store.similaritySearch(
    args.query,
    args.k ?? args.config.RAG_TOP_K,
    filter
  );

  return docs.map((doc) => ({
    text: doc.pageContent,
    metadata: doc.metadata as Record<string, unknown>,
  }));
}
