import type { QuizQuestion } from "./schemas";
import {
  isBareOptionLetter,
  normalizeAnswer,
  stripOptionLetterPrefix,
} from "./answers";

/**
 * Validates, deduplicates, resolves correctAnswer, and shuffles MCQ options
 * to eliminate LLM position-A bias and prevent invalid MCQ structures.
 */
export function normalizeQuizQuestion(
  raw: {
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
  },
  idx: number,
  fallbackUnit: number,
  fallbackBloom: "understand" | "apply" | "case_study" | "adaptive_mix",
  locale: "vi" | "en",
  shuffle = true
): QuizQuestion {
  const unitIdx = Math.max(1, raw.unitIndex || fallbackUnit || 1);
  const unitLbl =
    raw.unitLabel?.trim() ||
    (locale === "vi" ? `Mục ${unitIdx}` : `Unit ${unitIdx}`);
  const qId = `q${idx + 1}`;
  const resolvedBloom = raw.bloomLevel || fallbackBloom;

  if (raw.type === "mcq") {
    const dedupedOptions: string[] = [];
    const seen = new Set<string>();
    for (const opt of raw.options || []) {
      const clean = opt.trim();
      const key = normalizeAnswer(clean);
      if (clean && !seen.has(key)) {
        seen.add(key);
        dedupedOptions.push(clean);
      }
    }

    // Downgrade malformed MCQ (<2 distinct options) to open-ended safely
    if (dedupedOptions.length < 2) {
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

    // Resolve correctAnswer verbatim against one of the options (handling "A", "Option A", "A. text")
    const rawCorrect = raw.correctAnswer.trim();
    const normCorrect = normalizeAnswer(rawCorrect);
    const strippedCorrect = normalizeAnswer(stripOptionLetterPrefix(rawCorrect));
    let matchedCorrect = dedupedOptions.find(
      (opt) => normalizeAnswer(opt) === normCorrect
    );

    if (!matchedCorrect && strippedCorrect) {
      const strippedMatches = dedupedOptions.filter(
        (opt) => normalizeAnswer(stripOptionLetterPrefix(opt)) === strippedCorrect
      );
      if (strippedMatches.length === 1) {
        matchedCorrect = strippedMatches[0];
      }
    }

    if (!matchedCorrect) {
      const letterMatch = isBareOptionLetter(rawCorrect)
        ? rawCorrect.match(/^(?:option\s+)?([a-z])$/i)
        : rawCorrect.match(/^(?:option\s+)?([a-z])[.):\-](?:\s|$)/i);
      if (letterMatch) {
        const letterIdx = letterMatch[1].toLowerCase().charCodeAt(0) - 97;
        if (dedupedOptions[letterIdx]) {
          matchedCorrect = dedupedOptions[letterIdx];
        }
      }
    }
    if (!matchedCorrect) {
      // Never silently assume option A is correct. If the LLM gave an
      // unresolvable answer, downgrade to an open question instead of marking
      // a random option as the answer.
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

    const finalOptions = [...dedupedOptions];
    if (shuffle && finalOptions.length > 1) {
      for (let i = finalOptions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [finalOptions[i], finalOptions[j]] = [finalOptions[j], finalOptions[i]];
      }
    }

    // Map optionExplanations cleanly onto final options
    const cleanOptExplanations: Record<string, string> = {};
    if (raw.optionExplanations) {
      for (const [k, v] of Object.entries(raw.optionExplanations)) {
        if (!v?.trim()) continue;
        const normKey = normalizeAnswer(k);
        let matchedOpt = finalOptions.find(
          (o) => normalizeAnswer(o) === normKey
        );
        if (!matchedOpt) {
          const strippedKey = normalizeAnswer(stripOptionLetterPrefix(k));
          if (strippedKey) {
            const strippedMatches = finalOptions.filter(
              (o) =>
                normalizeAnswer(stripOptionLetterPrefix(o)) === strippedKey
            );
            if (strippedMatches.length === 1) {
              matchedOpt = strippedMatches[0];
            }
          }
        }
        if (matchedOpt) {
          cleanOptExplanations[matchedOpt] = v.trim();
        }
      }
    }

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
