interface ClozeMatch {
  start: number;
  end: number;
  answer: string;
  hint?: string;
}

function unescapeClozeLiteral(value: string): string {
  // Single-pass unescape so `\\::` keeps a literal backslash before `::`.
  return value.replace(/\\(::|[{}\\])/g, (_match, seq: string) =>
    seq === "\\" ? "\\" : seq
  );
}

/**
 * Balanced scanner for `{{cN::answer}}` and `{{cN::answer::hint}}` that safely
 * supports single colons (`O(n): linear`) and nested LaTeX braces (`{{c1::$\frac{a}{b}$}}`).
 */
function findClozeMatches(text: string): ClozeMatch[] {
  const matches: ClozeMatch[] = [];
  const openRe = /\{\{c\d+::/gi;
  let m: RegExpExecArray | null;

  while ((m = openRe.exec(text)) !== null) {
    const start = m.index;
    const bodyStart = start + m[0].length;
    let braceDepth = 0;
    let escaped = false;
    let end = -1;

    for (let i = bodyStart; i < text.length; i++) {
      const ch = text[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === "{") {
        braceDepth++;
      } else if (ch === "}") {
        if (braceDepth > 0) {
          braceDepth--;
        } else if (text[i + 1] === "}") {
          end = i + 2;
          break;
        }
      }
    }

    if (end === -1) continue;
    const body = text.slice(bodyStart, end - 2);
    if (!body.trim()) continue;

    // Split on the LAST `::` at braceDepth 0 for optional hint
    let hintSepIdx = -1;
    let depth = 0;
    let bodyEscaped = false;
    for (let i = 0; i < body.length - 1; i++) {
      if (bodyEscaped) {
        bodyEscaped = false;
        continue;
      }
      if (body[i] === "\\") {
        bodyEscaped = true;
        continue;
      }
      if (body[i] === "{") depth++;
      else if (body[i] === "}" && depth > 0) depth--;
      else if (depth === 0 && body[i] === ":" && body[i + 1] === ":") {
        hintSepIdx = i;
      }
    }

    const rawAnswer =
      hintSepIdx !== -1 ? body.slice(0, hintSepIdx) : body;
    const rawHint =
      hintSepIdx !== -1 ? body.slice(hintSepIdx + 2) : undefined;
    const answer = unescapeClozeLiteral(rawAnswer).trim();
    const hint = rawHint !== undefined ? unescapeClozeLiteral(rawHint).trim() : undefined;

    if (answer) {
      matches.push({ start, end, answer, hint: hint || undefined });
    }
    openRe.lastIndex = end;
  }

  return matches;
}

function replaceClozeMatches(
  text: string,
  replacer: (m: ClozeMatch) => string
): string {
  const matches = findClozeMatches(text);
  if (matches.length === 0) return text;
  let out = "";
  let cursor = 0;
  for (const m of matches) {
    out += text.slice(cursor, m.start) + replacer(m);
    cursor = m.end;
  }
  out += text.slice(cursor);
  return out;
}

export function hasClozeSyntax(text: string): boolean {
  return findClozeMatches(text).length > 0;
}

/**
 * Formats a Cloze card's front side by hiding the cloze target inside `[...]` or `[... (hint)]`.
 */
export function formatClozeFront(text: string): string {
  return replaceClozeMatches(text, (m) =>
    m.hint ? `**[... (${m.hint})]**` : "**[...]**"
  );
}

/**
 * Formats a Cloze card's revealed side by highlighting the hidden terms in bold.
 */
export function formatClozeBack(text: string): string {
  return replaceClozeMatches(text, (m) => `**${m.answer}**`);
}

function tokenizeNormalized(text: string): Set<string> {
  const plain = replaceClozeMatches(text, (m) => m.answer);
  return new Set(
    plain
      .toLowerCase()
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
