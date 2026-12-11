import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { PineconeStore } from "@langchain/pinecone";
import { Pinecone } from "@pinecone-database/pinecone";
import type { AppConfig } from "../../config.js";

export function createEmbeddings(config: AppConfig) {
  return new GoogleGenerativeAIEmbeddings({
    apiKey: config.GEMINI_API_KEY,
    model: config.GEMINI_EMBEDDING_MODEL,
    outputDimensionality: config.EMBEDDING_DIMENSION,
  });
}

export function getPineconeIndex(config: AppConfig) {
  const pinecone = new Pinecone({ apiKey: config.PINECONE_API_KEY });
  return pinecone.Index(config.PINECONE_INDEX_NAME);
}


export async function createStore(config: AppConfig) {
  const embeddings = createEmbeddings(config);
  const pineconeIndex = getPineconeIndex(config);
  return PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    maxConcurrency: 5,
  });
}
