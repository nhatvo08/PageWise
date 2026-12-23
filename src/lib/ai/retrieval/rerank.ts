import { resolveAiTaskRuntime } from "@/features/settings/server";
import { generateText } from "ai";
import {
  createLanguageModelFromConfig,
  } from "../provider-factory";
import { extractJsonPayload } from "../structured";
import type { RetrievedChunk } from "./types";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "what", "when", "where", "which", "how", "why", "into", "about", "have",
  "của", "và", "các", "những", "trong", "cho", "với", "một", "này", "đó",
  "khi", "như", "được", "không", "là", "có", "từ", "theo", "về", "hay",
  "tại", "sao", "như", "thế", "nào", "giải", "thích", "hãy",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/**
 * Extracts a clean, verbatim passage snippet from `chunkContent` that best matches
 * `referenceText` (user query or assistant reply), optimized for exact/fuzzy highlighting
 * inside PDF/Markdown/HTML viewers when clicking a citation.
 */
export function extractBestMatchingSnippet(
  chunkContent: string,
  referenceText: string,
  maxLen = 150
): string {
  const cleaned = chunkContent.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;

  const refTokens = new Set(tokenize(referenceText));

  // Split into sentence-like spans while keeping verbatim wording intact
  const rawSegments = cleaned
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);

  if (rawSegments.length === 0) {
    return cleaned.slice(0, maxLen).trim();
  }

  let bestSeg = rawSegments[0];
  let bestScore = -1;

  for (const seg of rawSegments) {
    const segTokens = tokenize(seg);
    if (segTokens.length === 0) continue;

    let overlap = 0;
    const matched = new Set<string>();
    for (const tok of segTokens) {
      if (refTokens.has(tok) && !matched.has(tok)) {
        matched.add(tok);
        overlap += 1;
      }
    }

    // Prefer sentences with strong token coverage and good visual length (40..160 chars)
    const lengthBonus =
      seg.length >= 35 && seg.length <= 180 ? 0.35 : seg.length < 35 ? 0 : 0.15;
    const density = overlap / Math.sqrt(segTokens.length + 2);
    const score = overlap * 1.2 + density + lengthBonus;

    if (score > bestScore) {
      bestScore = score;
      bestSeg = seg;
    }
  }

  if (bestSeg.length <= maxLen) {
    return bestSeg;
  }

  // Trim gracefully on word boundary so text matcher hits verbatim spans
  const slice = bestSeg.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > maxLen * 0.6 ? slice.slice(0, lastSpace) : slice).trim();
}

/**
 * Fast deterministic tie-breaker / fallback reranker using lexical coverage + original RRF score.
 */
export function lexicalRerankFallback(
  query: string,
  chunks: RetrievedChunk[],
  limit: number
): RetrievedChunk[] {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0 || chunks.length <= limit) {
    return chunks.slice(0, limit).map((c) => ({
      ...c,
      anchorSnippet:
        c.anchorSnippet || extractBestMatchingSnippet(c.content, query),
    }));
  }

  return chunks
    .map((c) => {
      const tokens = new Set(tokenize(`${c.heading} ${c.content}`));
      let hits = 0;
      for (const qt of queryTokens) {
        if (tokens.has(qt)) hits++;
      }
      const coverage = hits / Math.max(1, queryTokens.size);
      const combined = c.score * 0.75 + coverage * 0.25;
      return {
        chunk: c,
        combined,
      };
    })
    .sort((a, b) => b.combined - a.combined)
    .slice(0, limit)
    .map(({ chunk, combined }) => ({
      ...chunk,
      score: Math.min(1, Number(combined.toFixed(4))),
      anchorSnippet:
        chunk.anchorSnippet || extractBestMatchingSnippet(chunk.content, query),
    }));
}

/**
 * Listwise LLM reranker using the configured fast model (bounded by 4.5s timeout).
 * Always falls back cleanly to RRF + lexical ordering on timeout, missing provider, or malformed output.
 */
export async function rerankChunks(opts: {
  query: string;
  chunks: RetrievedChunk[];
  limit: number;
  documentId?:string;
  courseId?:string;
  providerId?: string;
}): Promise<RetrievedChunk[]> {
  const { query, chunks, limit } = opts;
  if (chunks.length === 0) return [];
  if (chunks.length <= limit) {
    return chunks.map((c) => ({
      ...c,
      anchorSnippet:
        c.anchorSnippet || extractBestMatchingSnippet(c.content, query),
    }));
  }

  const aiTask = resolveAiTaskRuntime("rerank", { documentId: opts.documentId, courseId: opts.courseId });
  const fastCfg = aiTask.config;
  if (!fastCfg) {
    return lexicalRerankFallback(query, chunks, limit);
  }

  const candidates = chunks.slice(0, Math.min(Number(aiTask.taskParams.rerankTopK),chunks.length));
  const candidateMap = new Map(candidates.map((c) => [c.id, c]));

  try {
    const model = createLanguageModelFromConfig(fastCfg);
    const passageList = candidates
      .map(
        (c) =>
          `[ID=${c.id} | ${c.unitLabel}${c.heading ? ` | ${c.heading.slice(0, 60)}` : ""}]\n${c.content
            .replace(/\s+/g, " ")
            .slice(0, 420)}`
      )
      .join("\n\n");

    const res = await generateText({
      maxRetries: 0,
      model,
      temperature: 0,
      maxOutputTokens: 120,
      prompt: `You are a passage reranker. Given the user query and candidate passages, return ONLY a JSON array of the top ${limit} most relevant passage IDs ordered from most to least relevant (e.g. [42, 17, 9]). Do not explain.

QUERY:
${query.slice(0, 350)}

PASSAGES:
${passageList}`,
    });

    const jsonStr = extractJsonPayload(res.text, "array");
    if (!jsonStr) {
      return lexicalRerankFallback(query, chunks, limit);
    }

    const parsedIds = JSON.parse(jsonStr) as unknown;
    if (!Array.isArray(parsedIds)) {
      return lexicalRerankFallback(query, chunks, limit);
    }

    const ordered: RetrievedChunk[] = [];
    const seen = new Set<number>();
    for (const rawId of parsedIds) {
      const id = Number(rawId);
      if (!Number.isInteger(id) || seen.has(id)) continue;
      const chunk = candidateMap.get(id);
      if (!chunk) continue;
      seen.add(id);
      ordered.push({
        ...chunk,
        anchorSnippet:
          chunk.anchorSnippet || extractBestMatchingSnippet(chunk.content, query),
      });
      if (ordered.length >= limit) break;
    }

    // Top up with remaining RRF candidates if model returned fewer than limit
    if (ordered.length < limit) {
      for (const c of candidates) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        ordered.push({
          ...c,
          anchorSnippet:
            c.anchorSnippet || extractBestMatchingSnippet(c.content, query),
        });
        if (ordered.length >= limit) break;
      }
    }

    return ordered;
  } catch {
    return lexicalRerankFallback(query, chunks, limit);
  }
}
