import type { SourceCitation } from "@/lib/api/types";
import type { StoredDocument, StoredVersion } from "./store";

type FixtureEntry = {
  keywords: string[];
  answer: string;
  excerpt: string;
  page: number;
};

const FIXTURES: Record<string, FixtureEntry[]> = {
  "policy-v1": [
    {
      keywords: ["refund", "return", "money back"],
      answer:
        "Refund requests must be made within 30 days of purchase. [1]",
      excerpt:
        "Refund requests must be submitted within 30 days of purchase.",
      page: 3,
    },
    {
      keywords: ["support", "contact", "email", "help"],
      answer: "You can reach support at help@docnest.example. [1]",
      excerpt: "Contact support at help@docnest.example for billing questions.",
      page: 2,
    },
  ],
  "policy-v2": [
    {
      keywords: ["refund", "return", "money back"],
      answer:
        "Refund requests must be made within 15 days of purchase. [1]",
      excerpt:
        "Refund requests must be submitted within 15 days of purchase.",
      page: 3,
    },
    {
      keywords: ["support", "contact", "email", "help"],
      answer: "You can reach support at help@docnest.example. [1]",
      excerpt: "Contact support at help@docnest.example for billing questions.",
      page: 2,
    },
  ],
};

const INSUFFICIENT =
  "I don't have enough information in the uploaded document to answer that question.";

function normalizeQuestion(q: string): string {
  return q.toLowerCase().replace(/\s+/g, " ").trim();
}

function matchFromText(
  question: string,
  text: string,
  document: StoredDocument,
  version: StoredVersion
): { answer: string; sources: SourceCitation[] } | null {
  const q = normalizeQuestion(question);
  const lower = text.toLowerCase();
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);

  for (const sentence of sentences) {
    const words = q.split(/\W+/).filter((w) => w.length > 3);
    const hits = words.filter((w) => sentence.toLowerCase().includes(w));
    if (hits.length >= Math.min(2, words.length)) {
      const excerpt = sentence.trim().slice(0, 280);
      return {
        answer: `${excerpt} [1]`,
        sources: [
          {
            citationId: "1",
            documentId: document.id,
            versionId: version.id,
            chunkId: `chunk_${version.id}_0`,
            documentName: document.originalName,
            page: version.textContent.includes("\n") ? null : 1,
            excerpt,
          },
        ],
      };
    }
  }

  if (lower.includes(q) && q.length > 8) {
    const idx = lower.indexOf(q);
    const excerpt = text.slice(idx, idx + 200).trim();
    return {
      answer: `${excerpt} [1]`,
      sources: [
        {
          citationId: "1",
          documentId: document.id,
          versionId: version.id,
          chunkId: `chunk_${version.id}_0`,
          documentName: document.originalName,
          page: null,
          excerpt,
        },
      ],
    };
  }

  return null;
}

export function generateMockAnswer(
  question: string,
  document: StoredDocument,
  version: StoredVersion
): { answer: string; sources: SourceCitation[] } {
  const fromText = matchFromText(question, version.textContent, document, version);
  if (fromText) return fromText;

  const fixtureList = FIXTURES[version.fixtureKey] ?? FIXTURES["policy-v1"];
  const q = normalizeQuestion(question);

  for (const entry of fixtureList) {
    if (entry.keywords.some((kw) => q.includes(kw))) {
      return {
        answer: entry.answer,
        sources: [
          {
            citationId: "1",
            documentId: document.id,
            versionId: version.id,
            chunkId: `chunk_${version.id}_1`,
            documentName: document.originalName,
            page: entry.page,
            excerpt: entry.excerpt,
          },
        ],
      };
    }
  }

  return { answer: INSUFFICIENT, sources: [] };
}

export function generateMockAnswerAcrossDocuments(
  question: string,
  pairs: { document: StoredDocument; version: StoredVersion }[]
): { answer: string; sources: SourceCitation[] } {
  for (const { document, version } of pairs) {
    const result = generateMockAnswer(question, document, version);
    if (result.answer !== INSUFFICIENT) {
      return result;
    }
  }
  return { answer: INSUFFICIENT, sources: [] };
}