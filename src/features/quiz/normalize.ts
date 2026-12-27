import type { QuizQuestion } from "./schemas";
import {
  isBareOptionLetter,
  normalizeAnswer,
  stripOptionLetterPrefix,
} from "./answers";

type RawQuizQuestion = {
  id?: string;
  type: "mcq" | "open";
  question: string;
  options?: string[];
  optionExplanations?: Record<string, string>;
  correctAnswer: string;
  explanation?: string;
  hint?: string;
  bloomLevel?: "understand" | "apply" | "case_study" | "adaptive_mix";
  unitIndex?: number;
  unitLabel?: string;
};

type BloomLevel = "understand" | "apply" | "case_study" | "adaptive_mix";

function buildOpenQuestion(
  qId: string,
  raw: RawQuizQuestion,
  resolvedBloom: BloomLevel,
  unitIdx: number,
  unitLbl: string
): QuizQuestion {
  return {
    id: qId,
    type: "open",
    question: raw.question.trim(),
    correctAnswer: raw.correctAnswer.trim(),
    explanation: raw.explanation?.trim() || "",
    hint: raw.hint?.trim() || "",
    bloomLevel: resolvedBloom,
    unitIndex: unitIdx,
    unitLabel: unitLbl,
  };
}

function dedupeMcqOptions(options?: string[]): string[] {
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const opt of options || []) {
    const clean = opt.trim();
    const key = normalizeAnswer(clean);
    if (clean && !seen.has(key)) {
      seen.add(key);
      deduped.push(clean);
    }
  }
  return deduped;
}

function resolveMcqCorrectAnswer(
  dedupedOptions: string[],
  rawCorrectInput: string
): string | undefined {
  const rawCorrect = rawCorrectInput.trim();
  const normCorrect = normalizeAnswer(rawCorrect);
  const direct = dedupedOptions.find((opt) => normalizeAnswer(opt) === normCorrect);
  if (direct) return direct;

  const strippedCorrect = normalizeAnswer(stripOptionLetterPrefix(rawCorrect));
  if (strippedCorrect) {
    const strippedMatches = dedupedOptions.filter(
      (opt) => normalizeAnswer(stripOptionLetterPrefix(opt)) === strippedCorrect
    );
    if (strippedMatches.length === 1) return strippedMatches[0];
  }

  const letterMatch = isBareOptionLetter(rawCorrect)
    ? rawCorrect.match(/^(?:option\s+)?([a-z])$/i)
    : rawCorrect.match(/^(?:option\s+)?([a-z])[.):\-](?:\s|$)/i);
  if (letterMatch) {
    const letterIdx = letterMatch[1].toLowerCase().charCodeAt(0) - 97;
    return dedupedOptions[letterIdx];
  }
  return undefined;
}

function shuffleOptions(options: string[]): string[] {
  const result = [...options];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function mapOptionExplanations(
  rawExplanations: Record<string, string> | undefined,
  finalOptions: string[]
): Record<string, string> {
  const clean: Record<string, string> = {};
  if (!rawExplanations) return clean;
  for (const [k, v] of Object.entries(rawExplanations)) {
    if (!v?.trim()) continue;
    const normKey = normalizeAnswer(k);
    let matchedOpt = finalOptions.find((o) => normalizeAnswer(o) === normKey);
    if (!matchedOpt) {
      const strippedKey = normalizeAnswer(stripOptionLetterPrefix(k));
      if (strippedKey) {
        const strippedMatches = finalOptions.filter(
          (o) => normalizeAnswer(stripOptionLetterPrefix(o)) === strippedKey
        );
        if (strippedMatches.length === 1) matchedOpt = strippedMatches[0];
      }
    }
    if (matchedOpt) clean[matchedOpt] = v.trim();
  }
  return clean;
}

/**
 * Validates, deduplicates, resolves correctAnswer, and shuffles MCQ options
 * to eliminate LLM position-A bias and prevent invalid MCQ structures.
 */
export function normalizeQuizQuestion(
  raw: RawQuizQuestion,
  idx: number,
  fallbackUnit: number,
  fallbackBloom: BloomLevel,
  locale: "vi" | "en",
  shuffle = true
): QuizQuestion {
  const unitIdx = Math.max(1, raw.unitIndex || fallbackUnit || 1);
  const unitLbl =
    raw.unitLabel?.trim() ||
    (locale === "vi" ? `Mục ${unitIdx}` : `Unit ${unitIdx}`);
  const qId = `q${idx + 1}`;
  const resolvedBloom = raw.bloomLevel || fallbackBloom;

  if (raw.type !== "mcq") {
    return buildOpenQuestion(qId, raw, resolvedBloom, unitIdx, unitLbl);
  }

  const dedupedOptions = dedupeMcqOptions(raw.options);
  // Downgrade malformed MCQ (<2 distinct options) to open-ended safely
  if (dedupedOptions.length < 2) {
    return buildOpenQuestion(qId, raw, resolvedBloom, unitIdx, unitLbl);
  }

  // Never silently assume option A is correct; downgrade unresolvable answers to open
  const matchedCorrect = resolveMcqCorrectAnswer(dedupedOptions, raw.correctAnswer);
  if (!matchedCorrect) {
    return buildOpenQuestion(qId, raw, resolvedBloom, unitIdx, unitLbl);
  }

  const finalOptions =
    shuffle && dedupedOptions.length > 1
      ? shuffleOptions(dedupedOptions)
      : [...dedupedOptions];
  const cleanOptExplanations = mapOptionExplanations(
    raw.optionExplanations,
    finalOptions
  );

  return {
    id: qId,
    type: "mcq",
    question: raw.question.trim(),
    options: finalOptions,
    ...(Object.keys(cleanOptExplanations).length > 0
      ? { optionExplanations: cleanOptExplanations }
      : {}),
    correctAnswer: matchedCorrect,
    explanation: raw.explanation?.trim() || "",
    hint: raw.hint?.trim() || "",
    bloomLevel: resolvedBloom,
    unitIndex: unitIdx,
    unitLabel: unitLbl,
  };
}
