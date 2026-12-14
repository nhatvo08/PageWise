import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { formatClozeBack } from "@/lib/learning/cloze";

const assistSchema = z.object({
  action: z.enum(["hint", "grade_recall"]),
  front: z.string().min(1).max(2000),
  back: z.string().min(1).max(4000),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  userAnswer: z.string().max(3000).optional().default(""),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const hintSchema = z.object({
  hint: z.string().min(4),
  mnemonic: z.string().optional().default(""),
});

const recallGradeSchema = z.object({
  score: z.number().min(0).max(1),
  suggestedRating: z.enum(["again", "hard", "good", "easy"]),
  feedback: z.string().min(4),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = assistSchema.parse(body);

    const providerCfg =
      parsed.action === "hint"
        ? getActiveFastProvider()
        : getActiveChatProvider();
    if (!providerCfg) {
      return NextResponse.json(
        {
          error:
            parsed.locale === "vi"
              ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm."
              : "No AI Provider configured. Please add one in Settings.",
        },
        { status: 400 }
      );
    }

    const model = createLanguageModelFromConfig(providerCfg);
    const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const profilePrompt = buildLearnerProfilePrompt(
      getLearnerProfile(),
      parsed.locale
    );
    const fullAnswer =
      parsed.cardType === "cloze"
        ? `${formatClozeBack(parsed.front)}\n${parsed.back}`
        : parsed.back;

    if (parsed.action === "hint") {
      const { data } = await generateStructuredJson({
        model,
        schema: hintSchema,
        expectedType: "object",
        temperature: 0.4,
        maxOutputTokens: 450,
        prompt: `You are helping a learner recall a flashcard during spaced repetition review in ${lang}.
Give a brief conceptual hint that nudges memory WITHOUT giving away the exact answer verbatim, plus a memorable mnemonic or vivid mental analogy.
${profilePrompt}
Return ONLY valid JSON: {"hint": "...", "mnemonic": "..."}

FLASHCARD FRONT:
${parsed.front}

REFERENCE ANSWER (DO NOT COPY VERBATIM):
${fullAnswer}`,
      });

      return NextResponse.json({
        action: "hint",
        hint: data.hint,
        mnemonic: data.mnemonic,
      });
    }

    // action === "grade_recall"
    const { data } = await generateStructuredJson({
      model,
      schema: recallGradeSchema,
      expectedType: "object",
      temperature: 0.15,
      maxOutputTokens: 600,
      prompt: `Evaluate the learner's typed Active Recall attempt in ${lang} against the reference flashcard answer, and recommend the best FSRS rating:
- "easy" (score 0.95–1.0): Completely accurate, crisp, and thorough.
- "good" (score 0.75–0.94): Correct core meaning even if worded differently or minor detail omitted.
- "hard" (score 0.4–0.74): Partially recalled, vague, or missed an important condition/keyword.
- "again" (score 0–0.39): Incorrect, blank, or missed the core concept.
${profilePrompt}
Return ONLY valid JSON: {"score": 0.85, "suggestedRating": "good", "feedback": "Brief constructive feedback highlighting what was nailed and what was missed."}

FLASHCARD FRONT:
${parsed.front}

REFERENCE ANSWER:
${fullAnswer}

LEARNER'S TYPED RECALL:
${parsed.userAnswer || "(empty)"}`,
    });

    return NextResponse.json({
      action: "grade_recall",
      score: data.score,
      suggestedRating: data.suggestedRating,
      feedback: data.feedback,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Flashcard AI assist failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
