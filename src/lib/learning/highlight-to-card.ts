import {
  DEFAULT_HIGHLIGHT_SEMANTICS,
  type HighlightColor,
  type HighlightItem,
  type HighlightSemanticMap,
  type HighlightSemanticRole,
} from "@/contracts";
import { hasClozeSyntax, isDuplicateCard } from "./cloze";

export interface ExtractedTermDefinition {
  term: string;
  definition: string;
  matchedPattern: boolean;
}

export interface DeterministicFlashcardDraft {
  front: string;
  back: string;
  cardType: "qa" | "cloze";
  unitIndex?: number;
  unitLabel?: string;
  highlightId?: string;
  role?: HighlightSemanticRole;
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "about", "which",
  "their", "there", "these", "those", "when", "where", "while", "being", "have",
  "has", "had", "was", "were", "are", "is", "be", "can", "could", "will", "would",
  "should", "may", "might", "also", "such", "than", "then", "them", "they", "only",
  "của", "các", "những", "được", "trong", "với", "cho", "như", "khi", "này", "đó",
  "một", "nhiều", "hoặc", "nhưng", "vì", "nên", "theo", "tại", "bằng", "về", "đến",
  "làm", "có", "không", "đã", "đang", "sẽ", "rất", "cũng", "chỉ", "hơn", "nhất",
]);

function cleanWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeClozeValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/::/g, "\\::").replace(/([{}])/g, "\\$1");
}

/**
 * Extracts a normalized `{ term, definition }` pair from highlighted text (and optional learner note)
 * using purely deterministic pattern matching (0 tokens).
 */
export function extractTermAndDefinition(
  selectedText: string,
  note?: string
): ExtractedTermDefinition {
  const clean = cleanWhitespace(selectedText);
  const cleanNote = cleanWhitespace(note || "");

  if (!clean) {
    return {
      term: cleanNote.slice(0, 80) || "Untitled Concept",
      definition: cleanNote,
      matchedPattern: false,
    };
  }

  // 1. Bold markdown term at start: **Term** ... or **Term**: ...
  const boldMatch = clean.match(/^\*\*([^*]{2,80})\*\*\s*(?:[:—–-]|là|is|are|means|refers to)?\s*(.+)$/i);
  if (boldMatch) {
    const term = cleanWhitespace(boldMatch[1]);
    const definition = cleanWhitespace(boldMatch[2]);
    if (term.length >= 2 && definition.length >= 4) {
      return { term, definition, matchedPattern: true };
    }
  }

  // 2. Colon or dash separator: "Term: definition" or "Term — definition"
  const sepMatch = clean.match(/^([^:;.!?—–\n]{2,72}?)\s*(?::|—|–|\s-\s)\s+(.{6,})$/);
  if (sepMatch) {
    const term = cleanWhitespace(sepMatch[1]).replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    const definition = cleanWhitespace(sepMatch[2]);
    if (term.split(/\s+/).length <= 8 && definition.length >= 6) {
      return { term, definition, matchedPattern: true };
    }
  }

  // 3. Vietnamese / English copula definition: "X được định nghĩa là Y", "X là Y", "X is Y", "X refers to Y"
  const defRe = /^([^,;.!?\n]{2,72}?)\s+(?:được\s+định\s+nghĩa\s+là|được\s+gọi\s+là|là\s+một|là|is\s+defined\s+as|refers\s+to|means|denotes|is|are)\s+(.{8,})$/i;
  const defMatch = clean.match(defRe);
  if (defMatch) {
    const term = cleanWhitespace(defMatch[1]).replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    const definition = cleanWhitespace(defMatch[2]);
    if (term.split(/\s+/).length <= 8) {
      return { term, definition, matchedPattern: true };
    }
  }

  // 4. Parenthetical English/technical term: "Khái niệm (Technical Term) ..."
  const parenMatch = clean.match(/^([^()]{2,55}?)\s*\(([A-Za-z][A-Za-z0-9\s/-]{1,45})\)\s*(.*)$/);
  if (parenMatch) {
    const term = cleanWhitespace(`${parenMatch[1]} (${parenMatch[2]})`);
    return {
      term: term.slice(0, 80),
      definition: clean,
      matchedPattern: true,
    };
  }

  // 5. Fallback: use short learner note as term if available, else leading phrase
  if (cleanNote && cleanNote.length <= 72 && !cleanNote.endsWith("?")) {
    return { term: cleanNote, definition: clean, matchedPattern: false };
  }

  const words = clean.split(/\s+/);
  const fallbackTerm = words.slice(0, Math.min(6, words.length)).join(" ");
  return {
    term: fallbackTerm.replace(/[,.;:]+$/, "").slice(0, 80),
    definition: clean,
    matchedPattern: false,
  };
}

function pickKeyPhraseForCloze(text: string): string | null {
  // Prefer quoted or parenthetical technical phrase
  const paren = text.match(/\(([A-Za-z0-9][A-Za-z0-9\s/-]{1,36})\)/);
  if (paren && paren[1].trim().length >= 3) return paren[1].trim();

  const quoted = text.match(/["“]([^"”]{3,42})["”]/);
  if (quoted && quoted[1].trim().length >= 3) return quoted[1].trim();

  // Prefer multi-word capitalized or technical token sequences
  const capSeq = text.match(/\b[A-Z][a-zA-Z0-9-]{2,}(?:\s+[A-Z][a-zA-Z0-9-]{2,}){0,2}\b/);
  if (capSeq && capSeq[0].length >= 4 && text.indexOf(capSeq[0]) > 0) {
    return capSeq[0];
  }

  // Prefer longest non-stopword 1-2 word span in the second half of the sentence
  const tokens = text.split(/\s+/);
  if (tokens.length < 3) return null;

  let bestToken = "";
  let bestScore = -1;
  for (let i = 1; i < tokens.length; i++) {
    const raw = tokens[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    const lower = raw.toLowerCase();
    if (raw.length < 4 || STOPWORDS.has(lower)) continue;
    const score = raw.length + (/\d/.test(raw) ? 4 : 0) + (i >= tokens.length / 3 ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestToken = raw;
    }
  }
  return bestToken || null;
}

/**
 * Deterministically builds a Cloze or Q&A flashcard from selected text and optional note (0 tokens).
 */
export function buildClozeFromText(
  selectedText: string,
  note?: string,
  locale: "vi" | "en" = "vi"
): DeterministicFlashcardDraft {
  const clean = cleanWhitespace(selectedText).slice(0, 900);
  const cleanNote = cleanWhitespace(note || "").slice(0, 300);

  if (hasClozeSyntax(clean)) {
    return {
      front: clean,
      back: cleanNote || clean,
      cardType: "cloze",
    };
  }

  // If the learner already wrote a question or explicit prompt as a note, honor it as Q&A
  if (cleanNote && (cleanNote.endsWith("?") || cleanNote.length >= 12)) {
    return {
      front: cleanNote,
      back: clean,
      cardType: "qa",
    };
  }

  const extracted = extractTermAndDefinition(clean, cleanNote);
  if (extracted.matchedPattern && extracted.term.length >= 2) {
    const idx = clean.toLowerCase().indexOf(extracted.term.toLowerCase());
    if (idx >= 0) {
      const target = clean.slice(idx, idx + extracted.term.length);
      const clozeFront =
        clean.slice(0, idx) +
        `{{c1::${escapeClozeValue(target)}}}` +
        clean.slice(idx + extracted.term.length);
      return {
        front: clozeFront,
        back: cleanNote ? `${extracted.term} — ${cleanNote}` : extracted.definition,
        cardType: "cloze",
      };
    }
  }

  const keyPhrase = pickKeyPhraseForCloze(clean);
  if (keyPhrase) {
    const idx = clean.indexOf(keyPhrase);
    if (idx >= 0) {
      const clozeFront =
        clean.slice(0, idx) +
        `{{c1::${escapeClozeValue(keyPhrase)}}}` +
        clean.slice(idx + keyPhrase.length);
      return {
        front: clozeFront,
        back: cleanNote || keyPhrase,
        cardType: "cloze",
      };
    }
  }

  const fallbackFront =
    cleanNote ||
    (locale === "vi"
      ? `Giải thích ý chính: "${extracted.term}"`
      : `Explain key idea: "${extracted.term}"`);
  return {
    front: fallbackFront,
    back: clean,
    cardType: "qa",
  };
}

/**
 * Converts a batch of highlights into deduplicated flashcard drafts deterministically.
 */
export function buildBatchCardsFromHighlights(
  highlights: Array<
    Pick<
      HighlightItem,
      "id" | "color" | "selectedText" | "note" | "unitIndex" | "unitLabel"
    >
  >,
  semanticsMap: HighlightSemanticMap = DEFAULT_HIGHLIGHT_SEMANTICS,
  existingFronts: string[] = [],
  locale: "vi" | "en" = "vi"
): {
  cards: DeterministicFlashcardDraft[];
  skippedDuplicates: number;
} {
  const seenFronts = [...existingFronts];
  const cards: DeterministicFlashcardDraft[] = [];
  let skippedDuplicates = 0;

  // Prioritize exam_focus, definition, key_point, example, then confusion
  const roleOrder: Record<HighlightSemanticRole, number> = {
    exam_focus: 0,
    definition: 1,
    key_point: 2,
    example: 3,
    confusion: 4,
  };

  const sorted = [...highlights].sort((a, b) => {
    const roleA = semanticsMap[a.color as HighlightColor]?.role ?? "key_point";
    const roleB = semanticsMap[b.color as HighlightColor]?.role ?? "key_point";
    return roleOrder[roleA] - roleOrder[roleB] || a.unitIndex - b.unitIndex;
  });

  for (const hl of sorted) {
    const text = cleanWhitespace(hl.selectedText);
    if (text.length < 4) continue;

    const role = semanticsMap[hl.color as HighlightColor]?.role ?? "key_point";
    let draft: DeterministicFlashcardDraft;

    if (role === "definition") {
      const extracted = extractTermAndDefinition(text, hl.note);
      if (extracted.matchedPattern) {
        draft = {
          front:
            locale === "vi"
              ? `${extracted.term} là gì?`
              : `What is ${extracted.term}?`,
          back: hl.note ? `${extracted.definition}\n\n(${hl.note})` : extracted.definition,
          cardType: "qa",
        };
      } else {
        draft = buildClozeFromText(text, hl.note, locale);
      }
    } else if (role === "confusion") {
      draft = {
        front:
          hl.note?.trim() ||
          (locale === "vi"
            ? `Cần làm rõ: ${text.slice(0, 140)}`
            : `Clarify concept: ${text.slice(0, 140)}`),
        back: text,
        cardType: "qa",
      };
    } else {
      draft = buildClozeFromText(text, hl.note, locale);
    }

    if (isDuplicateCard(draft.front, seenFronts)) {
      skippedDuplicates++;
      continue;
    }

    seenFronts.push(draft.front);
    cards.push({
      ...draft,
      unitIndex: hl.unitIndex,
      unitLabel: hl.unitLabel,
      highlightId: hl.id,
      role,
    });
  }

  return { cards, skippedDuplicates };
}
