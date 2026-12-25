import { extractBestMatchingSnippet } from "@/lib/ai/retrieval";
import { citationAnchor } from "./citation-anchor";
import type { CrossDocCitation } from "./schemas";

export interface RegisterPassageInput {
  documentId: string;
  unitIndex: number;
  unitLabel: string;
  heading?: string;
  content: string;
  query?: string;
  anchorSnippet?: string;
}

/**
 * Per-turn live citation registry for Course Chat & Course Generation Pipelines.
 * Ensures every initial RAG excerpt AND every passage fetched mid-loop by an
 * agent tool receives a stable 1-based inline index `[1]`, `[2]`, ... so all
 * inline citations remain verifiable and clickable into CourseDocumentStage.
 */
export class CourseCitationRegistry {
  private readonly docTitleMap: Map<string, string>;
  private readonly validDocIds: Set<string>;
  private readonly byKey = new Map<string, CrossDocCitation>();
  private readonly ordered: CrossDocCitation[] = [];

  constructor(docs: Array<{ id: string; title: string }>) {
    this.docTitleMap = new Map(docs.map((d) => [d.id, d.title]));
    this.validDocIds = new Set(docs.map((d) => d.id));
  }

  get size(): number {
    return this.ordered.length;
  }

  list(): CrossDocCitation[] {
    return [...this.ordered];
  }

  getByIndex(index: number): CrossDocCitation | undefined {
    if (!Number.isInteger(index) || index < 1 || index > this.ordered.length) {
      return undefined;
    }
    return this.ordered[index - 1];
  }

  register(input: RegisterPassageInput): CrossDocCitation | null {
    if (!this.validDocIds.has(input.documentId) || input.unitIndex < 1) {
      return null;
    }
    const query = input.query ?? "";
    const point = citationAnchor(input.content, query);
    const key = `${input.documentId}:${input.unitIndex}:${point.slice(0, 48)}`;
    const existing = this.byKey.get(key);
    if (existing) return existing;

    const citation: CrossDocCitation = {
      index: this.ordered.length + 1,
      documentId: input.documentId,
      documentTitle: this.docTitleMap.get(input.documentId) || "Document",
      unitIndex: input.unitIndex,
      unitLabel: input.unitLabel || `Unit ${input.unitIndex}`,
      heading: input.heading || "",
      snippet:
        point ||
        input.anchorSnippet ||
        extractBestMatchingSnippet(input.content, query, 140),
    };
    this.byKey.set(key, citation);
    this.ordered.push(citation);
    return citation;
  }

  /**
   * Formats a passage with its stable `[n]` header so the LLM can cite it
   * accurately inline.
   */
  formatPassage(citation: CrossDocCitation, content: string, maxChars?: number): string {
    const body = maxChars ? content.slice(0, maxChars) : content;
    return `--- [${citation.index}] Doc: "${citation.documentTitle}" | ${citation.unitLabel}${
      citation.heading ? ` | ${citation.heading}` : ""
    } ---\n${body}`;
  }

  /**
   * Extracts citations referenced in `finalText` (e.g. `[1]`, `[2][4]`), preserving
   * valid indices. If the model did not emit explicit numeric citations, returns
   * the top initial citations (up to 6) so the user still has clickable evidence.
   */
  finalizeForText(finalText: string): CrossDocCitation[] {
    if (this.ordered.length === 0) return [];
    const referenced = new Set<number>();
    const re = /\[(\d{1,3})\]/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(finalText)) !== null) {
      const idx = Number(match[1]);
      if (idx >= 1 && idx <= this.ordered.length) {
        referenced.add(idx);
      }
    }
    if (referenced.size === 0) {
      return this.ordered.slice(0, 6);
    }
    return Array.from(referenced)
      .sort((a, b) => a - b)
      .map((idx) => this.ordered[idx - 1])
      .filter((c): c is CrossDocCitation => Boolean(c));
  }

  /**
   * Repairs an out-of-range citation index by matching claim text against
   * registered citation snippets, falling back to index 1 if available.
   */
  repairIndex(rawIndex: number | null | undefined, claimText = ""): number | null {
    if (this.ordered.length === 0) return null;
    if (
      typeof rawIndex === "number" &&
      Number.isInteger(rawIndex) &&
      rawIndex >= 1 &&
      rawIndex <= this.ordered.length
    ) {
      return rawIndex;
    }
    const tokens = claimText
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3);
    if (tokens.length > 0) {
      let bestIdx = 1;
      let bestScore = -1;
      for (const c of this.ordered) {
        const hay = `${c.documentTitle} ${c.heading} ${c.snippet}`.toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (hay.includes(t)) score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          bestIdx = c.index ?? 1;
        }
      }
      if (bestScore > 0) return bestIdx;
    }
    return 1;
  }
}

const MAX_HEADER_CITATIONS_BYTES = 2600;

export function encodeCrossDocCitationsHeader(citations: CrossDocCitation[]): string {
  const compact: CrossDocCitation[] = [];
  for (const c of citations.slice(0, 8)) {
    const item: CrossDocCitation = {
      index: c.index,
      documentId: c.documentId,
      documentTitle: c.documentTitle.slice(0, 44),
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel.slice(0, 28),
      heading: (c.heading || "").slice(0, 44),
      snippet: c.snippet.slice(0, 88),
    };
    const encoded = encodeURIComponent(JSON.stringify([...compact, item]));
    if (encoded.length > MAX_HEADER_CITATIONS_BYTES) break;
    compact.push(item);
  }
  return encodeURIComponent(JSON.stringify(compact));
}
