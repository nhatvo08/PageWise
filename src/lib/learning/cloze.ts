const CLOZE_REGEX = /\{\{c\d+::([^:}]+)(?:::([^}]+))?\}\}/g;

export function hasClozeSyntax(text: string): boolean {
  return /\{\{c\d+::[^}]+\}\}/.test(text);
}

/**
 * Formats a Cloze card's front side by hiding the cloze target inside `[...]` or `[hint]`.
 */
export function formatClozeFront(text: string): string {
  return text.replace(CLOZE_REGEX, (_match, _answer: string, hint?: string) =>
    hint ? `**[... (${hint.trim()})]**` : "**[...]**"
  );
}

/**
 * Formats a Cloze card's revealed side by highlighting the hidden terms in bold.
 */
export function formatClozeBack(text: string): string {
  return text.replace(
    CLOZE_REGEX,
    (_match, answer: string) => `**${answer.trim()}**`
  );
}

function tokenizeNormalized(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/\{\{c\d+::|::[^}]+|\}\}/g, " ")
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

/**
 * Checks whether a candidate flashcard front is likely a duplicate of any existing card.
 */
export function isDuplicateCard(
  candidateFront: string,
  existingFronts: string[],
  threshold = 0.68
): boolean {
  const normCand = candidateFront.trim().toLowerCase();
  if (!normCand) return false;
  const candTokens = tokenizeNormalized(normCand);

  for (const existing of existingFronts) {
    const normEx = existing.trim().toLowerCase();
    if (!normEx) continue;
    if (normCand === normEx) return true;
    if (
      normCand.length >= 20 &&
      normEx.length >= 20 &&
      (normCand.includes(normEx) || normEx.includes(normCand))
    ) {
      return true;
    }
    const exTokens = tokenizeNormalized(normEx);
    if (candTokens.size === 0 || exTokens.size === 0) continue;
    let intersection = 0;
    for (const tok of candTokens) {
      if (exTokens.has(tok)) intersection++;
    }
    const union = candTokens.size + exTokens.size - intersection;
    if (union > 0 && intersection / union >= threshold) {
      return true;
    }
  }
  return false;
}
