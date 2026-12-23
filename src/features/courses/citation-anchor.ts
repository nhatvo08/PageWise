/** Preserve an exact source locator even when a retrieval chunk contains many rows/cues. */
export function citationAnchor(text: string, query: string) {
  const lines = text.split(/\r?\n/).filter((line) => /^(?:\[\d{1,3}:\d\d(?::\d\d)?\]|R\d+ \|)/.test(line));
  if (!lines.length) return "";
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || [])].slice(0, 64);
  let best = "",
    score = -1;
  for (const line of lines) {
    const lower = line.toLowerCase();
    const value = terms.reduce((n, term) => n + (lower.includes(term) ? term.length : 0), 0);
    if (value > score) {
      score = value;
      best = line;
    }
  }
  return best.slice(0, 200);
}
