/**
 * Same role as Python:
 *   embedding = OllamaEmbeddings(model="nomic-embed-text:latest", ...)
 *   PineconeVectorStore.from_documents(..., index_name=...)
 *
 * Creates the Pinecone index once if it does not exist (does not delete/recreate).
 */
import { OllamaEmbeddings } from "@langchain/ollama";
import { PineconeStore } from "@langchain/pinecone";
import { Pinecone } from "@pinecone-database/pinecone";
import type { AppConfig } from "../../config.js";

export function createEmbeddings(config: AppConfig) {
  return new OllamaEmbeddings({
    model: config.OLLAMA_EMBEDDING_MODEL,
    baseUrl: config.OLLAMA_BASE_URL,
    dimensions: config.EMBEDDING_DIMENSION,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Ensure index exists, then return a data client for it. */
export async function getPineconeIndex(config: AppConfig) {
  const pinecone = new Pinecone({ apiKey: config.PINECONE_API_KEY });
  const name = config.PINECONE_INDEX_NAME;

  const listed = await pinecone.listIndexes();
  const exists = listed.indexes?.some((i) => i.name === name) ?? false;

  if (!exists) {
    console.info(
      `Pinecone index "${name}" not found; creating (dim=${config.EMBEDDING_DIMENSION})...`
    );
    await pinecone.createIndex({
      name,
      dimension: config.EMBEDDING_DIMENSION,
      metric: "cosine",
      spec: {
        serverless: {
          cloud: config.PINECONE_CLOUD,
          region: config.PINECONE_REGION,
        },
      },
    });

    // Wait until ready (first create can take ~30–60s)
    for (let attempt = 0; attempt < 60; attempt++) {
      const desc = await pinecone.describeIndex(name);
      if (desc.status?.ready) {
        console.info(`Pinecone index "${name}" is ready.`);
        break;
      }
      await sleep(2000);
      if (attempt === 59) {
        throw new Error(
          `Pinecone index "${name}" was created but did not become ready in time.`
        );
      }
    }
  }

  return pinecone.Index(name);
}

export async function createStore(config: AppConfig) {
  const embeddings = createEmbeddings(config);
  const pineconeIndex = await getPineconeIndex(config);
  return PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    maxConcurrency: 5,
  });
}
