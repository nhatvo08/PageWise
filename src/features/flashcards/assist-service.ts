import { z } from "zod";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { formatClozeBack, hasClozeSyntax } from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import { ApiError } from "@/shared/api/route-handler";

export const flashcardAssistSchema = z.object({
  action: z.enum(["hint", "grade_recall", "rewrite_leech", "distill_mistake"]),
  front: z.string().min(1).max(2000),
  back: z.string().min(1).max(4000),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  userAnswer: z.string().max(3000).optional().default(""),
  hintUsed: z.boolean().optional().default(false),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

type FlashcardAssistInput = z.infer<typeof flashcardAssistSchema>;

const hintSchema = z.object({
  hint: z.string().min(4),
  mnemonic: z.string().optional().default(""),
});

const recallGradeSchema = z.object({
  score: z.number().min(0).max(1),
  suggestedRating: z.enum(["again", "hard", "good", "easy"]),
  feedback: z.string().min(4),
});

const rewriteCardSchema = z.object({
  front: z.string().min(3).max(1800),
  back: z.string().min(2).max(3600),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  mnemonic: z.string().optional().default(""),
});

function calibrateSuggestedRating(score: number, hintUsed: boolean): FsrsRatingKey {
  if (score < 0.4) return "again";
  if (score < 0.75) return "hard";
  if (hintUsed) return score >= 0.9 ? "good" : "hard";
  return score >= 0.95 ? "easy" : "good";
}

interface AssistRuntime {
  model: ReturnType<typeof createLanguageModelFromConfig>;
  repairModel: ReturnType<typeof createLanguageModelFromConfig>;
  providerCfg: NonNullable<ReturnType<typeof resolveAiTaskRuntime>["config"]>;
  lang: string;
  profilePrompt: string;
  fullAnswer: string;
  abortSignal: AbortSignal;
}

async function runHintAssist(parsed: FlashcardAssistInput, rt: AssistRuntime) {
  const { data } = await generateStructuredJson({
    model: rt.model,
    repairModel: rt.repairModel,
    providerConfig: rt.providerCfg,
    schema: hintSchema,
    expectedType: "object",
    temperature: 0.4,
    maxOutputTokens: 450,
    abortSignal: rt.abortSignal,
    prompt: `You are helping a learner recall a flashcard during spaced repetition review in ${rt.lang}.
Give a brief conceptual hint that nudges memory WITHOUT giving away the exact answer verbatim, plus a memorable mnemonic or vivid mental analogy.
${rt.profilePrompt}
Return ONLY valid JSON: {"hint": "...", "mnemonic": "..."}

FLASHCARD FRONT:
${parsed.front}

REFERENCE ANSWER (DO NOT COPY VERBATIM):
${rt.fullAnswer}`,
  });
  return { action: "hint", hint: data.hint, mnemonic: data.mnemonic };
}

async function runRewriteLeechAssist(parsed: FlashcardAssistInput, rt: AssistRuntime) {
  const { data } = await generateStructuredJson({
    model: rt.model,
    repairModel: rt.repairModel,
    providerConfig: rt.providerCfg,
    schema: rewriteCardSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: 800,
    abortSignal: rt.abortSignal,
    prompt: `This flashcard is a "leech" — the learner has forgotten it multiple times. Rewrite it in ${rt.lang} so it is crisp, atomic (tests ONE clear idea), unambiguous, and much easier to remember.
Include a concise memorable analogy/mnemonic appended to the back if helpful.
Use "qa" or "cloze" (with {{c1::term}} syntax) — whichever fits best.
${rt.profilePrompt}
Return ONLY valid JSON: {"front": "...", "back": "...", "cardType": "qa", "mnemonic": "..."}

ORIGINAL HARD CARD FRONT:
${parsed.front}

ORIGINAL HARD CARD BACK:
${rt.fullAnswer}`,
  });
  const cleanFront = data.front.trim();
  const cleanBack = data.mnemonic
    ? `${data.back.trim()}\n\n> 💡 ${data.mnemonic.trim()}`
    : data.back.trim();
  return {
    action: "rewrite_leech",
    front: cleanFront,
    back: cleanBack,
    cardType: hasClozeSyntax(cleanFront) ? "cloze" : "qa",
  };
}

async function runDistillMistakeAssist(parsed: FlashcardAssistInput, rt: AssistRuntime) {
  const { data } = await generateStructuredJson({
    model: rt.model,
    repairModel: rt.repairModel,
    providerConfig: rt.providerCfg,
    schema: rewriteCardSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: 700,
    abortSignal: rt.abortSignal,
    prompt: `Convert this missed quiz question into ONE standalone, atomic Active Recall flashcard in ${rt.lang}.
Strict rules:
- NEVER copy multiple-choice phrasing like "Which of the following..." or "Select the correct option...".
- Rewrite the front as a direct, self-contained conceptual question (or Cloze with {{c1::...}}) targeting the core misconception.
- Make the back concise, crystal clear, and grounded in the explanation.
${rt.profilePrompt}
Return ONLY valid JSON: {"front": "...", "back": "...", "cardType": "qa"}

MISSED QUIZ QUESTION:
${parsed.front}

LEARNER'S WRONG ANSWER:
${parsed.userAnswer || "(blank)"}

REFERENCE ANSWER & EXPLANATION:
${parsed.back}`,
  });
  const cleanFront = data.front.trim();
  return {
    action: "distill_mistake",
    front: cleanFront,
    back: data.back.trim(),
    cardType: hasClozeSyntax(cleanFront) ? "cloze" : "qa",
  };
}

async function runGradeRecallAssist(parsed: FlashcardAssistInput, rt: AssistRuntime) {
  const { data } = await generateStructuredJson({
    model: rt.model,
    repairModel: rt.repairModel,
    providerConfig: rt.providerCfg,
    schema: recallGradeSchema,
    expectedType: "object",
    temperature: 0.15,
    maxOutputTokens: 600,
    abortSignal: rt.abortSignal,
    prompt: `Evaluate the learner's typed Active Recall attempt in ${rt.lang} against the reference flashcard answer, and recommend the best FSRS rating:
- "easy" (score 0.95–1.0): Completely accurate, crisp, and thorough (ONLY if hintUsed is false).
- "good" (score 0.75–0.94): Correct core meaning even if worded differently or minor detail omitted.
- "hard" (score 0.4–0.74): Partially recalled, vague, or missed an important condition/keyword.
- "again" (score 0–0.39): Incorrect, blank, or missed the core concept.
${parsed.hintUsed ? "NOTE: The learner used an AI hint before answering — do NOT rate 'easy'; cap at 'hard' or 'good'." : ""}
${rt.profilePrompt}
Return ONLY valid JSON: {"score": 0.85, "suggestedRating": "good", "feedback": "Brief constructive feedback highlighting what was nailed and what was missed."}

FLASHCARD FRONT:
${parsed.front}

REFERENCE ANSWER:
${rt.fullAnswer}

LEARNER'S TYPED RECALL:
${parsed.userAnswer}`,
  });
  return {
    action: "grade_recall",
    score: data.score,
    suggestedRating: calibrateSuggestedRating(data.score, parsed.hintUsed),
    feedback: data.feedback,
  };
}

export async function runFlashcardAssist(
  parsed: FlashcardAssistInput,
  abortSignal: AbortSignal
) {
  if (parsed.action === "grade_recall" && !parsed.userAnswer.trim()) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Hãy nhập câu trả lời bạn nhớ trước khi bấm AI Chấm."
        : "Please type your recalled answer before requesting AI grading."
    );
  }

  const aiTask = resolveAiTaskRuntime("flashcardAssist", { locale: parsed.locale });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const model = createLanguageModelFromConfig(providerCfg);
  const rt: AssistRuntime = {
    model,
    repairModel: aiTask.repairConfig ? createLanguageModelFromConfig(aiTask.repairConfig) : model,
    providerCfg,
    lang: parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English",
    profilePrompt: buildLearnerProfilePrompt(getLearnerProfile(), parsed.locale),
    fullAnswer:
      parsed.cardType === "cloze"
        ? `${formatClozeBack(parsed.front)}\n${parsed.back}`
        : parsed.back,
    abortSignal,
  };

  if (parsed.action === "hint") return runHintAssist(parsed, rt);
  if (parsed.action === "rewrite_leech") return runRewriteLeechAssist(parsed, rt);
  if (parsed.action === "distill_mistake") return runDistillMistakeAssist(parsed, rt);
  return runGradeRecallAssist(parsed, rt);
}
