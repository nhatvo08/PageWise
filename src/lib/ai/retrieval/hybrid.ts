import { generateText } from "ai";
import {
  createLanguageModelFromConfig,
  getActiveFastProvider,
} from "../provider-factory";
import { searchChunksFts } from "./fts";
import { searchChunksVector } from "./vector";
import {
  expandWithNeighborChunks,
  getStratifiedDocumentChunks,
} from "./context";
import type { RetrievedChunk } from "./types";

export async function rewriteQueryWithHistory(opts: {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  documentTitle: string;
  locale: "vi" | "en";
  providerId?: string;
}): Promise<string> {
  const { message, history, documentTitle, providerId } = opts;
  if (history.length < 2) return message;

  const lower = message.toLowerCase();
  const looksFollowUp =
    message.length < 130 ||
    /\b(nó|cái đó|cái này|ý trên|ví dụ đó|đoạn đó|kỹ hơn|rõ hơn|tiếp|tại sao vậy|it|that|this|above|more|why|how so|elaborate)\b/i.test(
      lower
    );
  if (!looksFollowUp) return message;

  const fastCfg = getActiveFastProvider(providerId);
  if (!fastCfg) return message;

  try {
    const model = createLanguageModelFromConfig(fastCfg);
    const recent = history
      .slice(-4)
      .map(
        (m) =>
          `${m.role === "user" ? "User" : "Tutor"}: ${m.content.slice(0, 350)}`
      )
      .join("\n");

    const res = await generateText({
      model,
      temperature: 0.1,
      maxOutputTokens: 120,
      prompt: `Rewrite the latest user message into a concise standalone search query (keywords & key concepts) for retrieving relevant passages from "${documentTitle}".
Preserve the original language (and key technical terms). Return ONLY the rewritten query text, nothing else.

RECENT CONVERSATION:
${recent}

LATEST USER MESSAGE:
${message}`,
    });

    const rewritten = res.text.replace(/^["']|["']$/g, "").trim();
    if (rewritten.length >= 3 && rewritten.length <= 350) {
      return rewritten;
    }
    return message;
  } catch {
    return message;
  }
}

export async function hybridRetrieve(
  documentId: string,
  query: string,
  limit = 6,
  options?: { expandNeighbors?: boolean; maxWithNeighbors?: number }
): Promise<RetrievedChunk[]> {
  const ftsResults = searchChunksFts(documentId, query, limit * 2);
  const merged = new Map<number, RetrievedChunk>();

  for (const item of ftsResults) {
    merged.set(item.id, { ...item });
  }

  const vectorResults = await searchChunksVector(documentId, query, limit * 2);
  for (const item of vectorResults) {
    const existing = merged.get(item.id);
    if (existing) {
      existing.score = existing.score * 0.5 + item.score * 0.5 + 0.15;
      existing.source = "hybrid";
    } else {
      merged.set(item.id, { ...item });
    }
  }

  const ranked = Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  if (ranked.length === 0) {
    return getStratifiedDocumentChunks(documentId, limit);
  }

  if (options?.expandNeighbors) {
    return expandWithNeighborChunks(
      documentId,
      ranked,
      options.maxWithNeighbors ?? limit + 3
    );
  }

  return ranked;
}
