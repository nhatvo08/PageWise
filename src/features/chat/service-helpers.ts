import { safeJsonParse } from "@/lib/utils";
import type { ChatCitation, ChatMessagePart } from "./schemas";

export const DEFAULT_CHAT_SESSION_TITLES = new Set([
  "Cuộc trò chuyện mới",
  "New chat",
  "Hỏi đáp chính",
  "Main Chat",
]);

const MAX_HEADER_CITATIONS_BYTES = 1800;

/**
 * Checks whether an assistant message row contains anything user-visible
 * (non-empty text, an action card, or a code execution result).
 * Shared by reader chat and standalone chat.
 */
export function hasVisibleAssistantResult(content: string, partsJson: string): boolean {
  if (content.trim()) return true;
  return safeJsonParse<ChatMessagePart[]>(partsJson, []).some(
    (part) => part.type === "action-card" || part.type === "code-execution"
  );
}

/**
 * Extracts validated 1-based `[[unit: N | ...]]` citation indices from final assistant text.
 */
export function extractCitedUnitsFromText(text: string, maxUnit: number): Set<number> {
  const units = new Set<number>();
  const re = /\[\[unit:\s*(\d+)\s*\|[^\]]+\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const idx = Number(m[1]);
    if (Number.isInteger(idx) && idx >= 1 && idx <= maxUnit) {
      units.add(idx);
    }
  }
  return units;
}

/**
 * Builds a URL-encoded compact citations payload safe for HTTP response headers.
 */
export function buildCompactHeaderCitations(citations: ChatCitation[]): string {
  const compact: ChatCitation[] = [];
  for (const c of citations.slice(0, 5)) {
    const item: ChatCitation = {
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel.slice(0, 48),
      heading: (c.heading || "").slice(0, 64),
      snippet: c.snippet.slice(0, 90),
    };
    const candidate = encodeURIComponent(JSON.stringify([...compact, item]));
    if (candidate.length > MAX_HEADER_CITATIONS_BYTES) break;
    compact.push(item);
  }
  return encodeURIComponent(JSON.stringify(compact));
}
