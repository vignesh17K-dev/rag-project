/**
 * Query the indexed docs (similarity search).
 * Equivalent to store.similarity_search(query) in LangChain Python.
 */
import type { AppConfig } from "../../config.js";
import { createStore } from "./createStore.js";

export async function retrieve(args: {
  query: string;
  config: AppConfig;
  k?: number;
  ownerId?: string;
  documentId?: string;
}) {
  const store = await createStore(args.config);

  const filter: Record<string, string> = {};
  if (args.ownerId) filter.owner_id = args.ownerId;
  if (args.documentId) filter.document_id = args.documentId;

  const docs = await store.similaritySearch(
    args.query,
    args.k ?? 4,
    Object.keys(filter).length > 0 ? filter : undefined
  );

  return docs.map((doc) => ({
    text: doc.pageContent,
    metadata: doc.metadata,
  }));
}
