import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import {
  buildWholeDocumentContext,
  getChunksForUnit,
  getChunksForUnitRange,
  hybridRetrieve,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";

export interface QuizQuestion {
  id: string;
  type: "mcq" | "open";
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  hint?: string;
  bloomLevel?: "understand" | "apply" | "case_study";
  unitIndex: number;
  unitLabel: string;
}

const generateQuizSchema = z.object({
  documentId: z.string().min(1),
  startUnit: z.number().int().min(1).optional().default(1),
  endUnit: z.number().int().min(1).optional().default(1),
  wholeBook: z.boolean().optional().default(false),
  scope: z.enum(["unit", "range", "book", "notes", "mistakes"]).optional(),
  bloomLevel: z
    .enum(["understand", "apply", "case_study"])
    .optional()
    .default("understand"),
  count: z.number().int().min(2).max(12).optional().default(5),
  quizType: z.enum(["mcq", "open", "mixed"]).optional().default("mixed"),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const quizResponseSchema = z.object({
  title: z.string().optional(),
  questions: z
    .array(
      z.object({
        id: z.string().optional(),
        type: z.enum(["mcq", "open"]),
        question: z.string().min(4),
        options: z.array(z.string()).optional(),
        correctAnswer: z.string().min(1),
        explanation: z.string().optional().default(""),
        hint: z.string().optional().default(""),
        unitIndex: z.number().int().optional(),
        unitLabel: z.string().optional(),
      })
    )
    .min(1),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    return NextResponse.json({ error: "documentId required" }, { status: 400 });
  }

  const db = getDb();
  const rows = db
    .select()
    .from(schema.quizzes)
    .where(eq(schema.quizzes.documentId, documentId))
    .orderBy(desc(schema.quizzes.createdAt))
    .all();

  const quizIds = rows.map((q) => q.id);
  const attempts =
    quizIds.length > 0
      ? db
          .select()
          .from(schema.quizAttempts)
          .orderBy(desc(schema.quizAttempts.createdAt))
          .all()
          .filter((a) => quizIds.includes(a.quizId))
      : [];

  const latestAttemptByQuiz = new Map<
    string,
    typeof schema.quizAttempts.$inferSelect
  >();
  const attemptCountByQuiz = new Map<string, number>();
  for (const a of attempts) {
    attemptCountByQuiz.set(a.quizId, (attemptCountByQuiz.get(a.quizId) || 0) + 1);
    if (!latestAttemptByQuiz.has(a.quizId)) {
      latestAttemptByQuiz.set(a.quizId, a);
    }
  }

  const quizzes = rows.map((q) => {
    const last = latestAttemptByQuiz.get(q.id);
    return {
      id: q.id,
      documentId: q.documentId,
      title: q.title,
      scopeLabel: q.scopeLabel,
      questions: safeJsonParse<QuizQuestion[]>(q.questionsJson, []),
      attemptCount: attemptCountByQuiz.get(q.id) || 0,
      latestAttempt: last
        ? {
            id: last.id,
            score: last.score,
            maxScore: last.maxScore,
            answers: safeJsonParse<Record<string, string>>(last.answersJson, {}),
            results: safeJsonParse<
              Array<{
                questionId: string;
                isCorrect: boolean;
                score: number;
                feedback: string;
              }>
            >(last.resultsJson, []),
            createdAt: last.createdAt,
          }
        : null,
      createdAt: q.createdAt,
    };
  });

  return NextResponse.json({ quizzes });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = generateQuizSchema.parse(body);

    const providerCfg = getActiveChatProvider();
    if (!providerCfg) {
      return NextResponse.json(
        { error: "No AI Provider configured. Please add one in Settings." },
        { status: 400 }
      );
    }

    const db = getDb();
    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, parsed.documentId))
      .get();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const resolvedScope: "unit" | "range" | "book" | "notes" | "mistakes" =
      parsed.scope || (parsed.wholeBook ? "book" : "unit");

    const fastCfg = getActiveFastProvider();
    const model = createLanguageModelFromConfig(providerCfg);
    const fastModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

    let contextText = "";
    let mistakesBrief = "";

    if (resolvedScope === "notes") {
      const noteRows = db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.documentId, doc.id))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all();

      const highlightRows = db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.documentId, doc.id))
        .orderBy(desc(schema.highlights.updatedAt))
        .all();

      const parts: string[] = [];
      for (const n of noteRows) {
        const uIdx = n.unitIndex || 1;
        const uLbl =
          n.unitLabel ||
          (parsed.locale === "vi" ? "Ghi chú bài học" : "Lesson Note");
        parts.push(
          `[Note: ${n.title || "Untitled"} | ${uLbl} | unitIndex=${uIdx}]\n${n.content}`
        );
      }
      for (const h of highlightRows) {
        parts.push(
          `[Highlight | ${h.unitLabel || `Mục ${h.unitIndex}`} | unitIndex=${h.unitIndex}]\n"${h.selectedText}"${h.note ? `\nNote: ${h.note}` : ""}`
        );
      }

      if (parts.length === 0) {
        return NextResponse.json(
          {
            error:
              parsed.locale === "vi"
                ? "Bạn chưa có ghi chú hoặc highlight nào trong tài liệu này để tạo Quiz."
                : "You don't have any notes or highlights in this document yet to generate a quiz.",
          },
          { status: 400 }
        );
      }
      contextText = parts.join("\n\n").slice(0, 14000);
    } else if (resolvedScope === "mistakes") {
      // Collect past quiz mistakes + high-lapse flashcards for adaptive remediation
      const docQuizzes = db
        .select()
        .from(schema.quizzes)
        .where(eq(schema.quizzes.documentId, doc.id))
        .all();
      const quizMap = new Map(
        docQuizzes.map((q) => [
          q.id,
          safeJsonParse<QuizQuestion[]>(q.questionsJson, []),
        ])
      );
      const quizIds = new Set(docQuizzes.map((q) => q.id));
      const allAttempts = db
        .select()
        .from(schema.quizAttempts)
        .orderBy(desc(schema.quizAttempts.createdAt))
        .all()
        .filter((a) => quizIds.has(a.quizId));

      const weakUnits = new Set<number>();
      const mistakeLines: string[] = [];
      const seenQ = new Set<string>();

      for (const att of allAttempts.slice(0, 10)) {
        const qs = quizMap.get(att.quizId) || [];
        const resArr = safeJsonParse<
          Array<{ questionId: string; isCorrect: boolean; score: number }>
        >(att.resultsJson, []);
        for (const r of resArr) {
          if (r.isCorrect && r.score >= 0.8) continue;
          const qObj = qs.find((x) => x.id === r.questionId);
          if (!qObj || seenQ.has(qObj.question)) continue;
          seenQ.add(qObj.question);
          weakUnits.add(qObj.unitIndex || 1);
          mistakeLines.push(
            `- [${qObj.unitLabel} | unitIndex=${qObj.unitIndex}] Missed question: "${qObj.question}" (Key concept: ${qObj.correctAnswer})`
          );
        }
      }

      const hardCards = db
        .select()
        .from(schema.flashcards)
        .where(eq(schema.flashcards.documentId, doc.id))
        .all()
        .filter((c) => c.lapses > 0 || c.difficulty >= 7)
        .slice(0, 8);

      for (const c of hardCards) {
        weakUnits.add(c.unitIndex || 1);
        mistakeLines.push(
          `- [${c.unitLabel} | unitIndex=${c.unitIndex}] Struggling flashcard (${c.lapses} lapses): "${c.front}" → "${c.back.slice(0, 160)}"`
        );
      }

      if (mistakeLines.length === 0) {
        return NextResponse.json(
          {
            error:
              parsed.locale === "vi"
                ? "Chưa có câu làm sai hay thẻ hay quên nào trong tài liệu này. Hãy làm một bài Quiz thường trước nhé!"
                : "No past quiz mistakes or struggling flashcards found yet. Take a regular quiz first!",
          },
          { status: 400 }
        );
      }

      mistakesBrief = mistakeLines.slice(0, 12).join("\n");
      const weakChunks = Array.from(weakUnits)
        .slice(0, 5)
        .flatMap((u) => getChunksForUnit(doc.id, u).slice(0, 2));
      contextText = weakChunks
        .map((c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`)
        .join("\n\n")
        .slice(0, 12000);
    } else if (resolvedScope === "book") {
      const whole = await buildWholeDocumentContext({
        documentId: doc.id,
        documentTitle: doc.title,
        mapModel: fastModel,
        locale: parsed.locale,
      });
      contextText = whole.contextText;
    } else {
      const startU = parsed.startUnit;
      const endU =
        resolvedScope === "unit"
          ? startU
          : Math.max(startU, parsed.endUnit);
      let chunks = getChunksForUnitRange(doc.id, startU, endU, 12);
      if (chunks.length === 0) {
        chunks = await hybridRetrieve(doc.id, doc.title, 6);
      }
      contextText = chunks
        .map((c) => `[${c.unitLabel} | unitIndex=${c.unitIndex}]\n${c.content}`)
        .join("\n\n")
        .slice(0, 14000);
    }

    const typeInstruction =
      parsed.quizType === "mcq"
        ? 'All questions must have "type": "mcq" with exactly 4 distinct strings in "options" and "correctAnswer" matching one option verbatim.'
        : parsed.quizType === "open"
          ? 'All questions must have "type": "open" with no options and a concise, clear reference answer in "correctAnswer".'
          : 'Mix "mcq" (with 4 distinct "options" and verbatim "correctAnswer") and "open" (short conceptual answer) questions.';

    const bloomInstruction: Record<"understand" | "apply" | "case_study", string> = {
      understand:
        "Cognitive level: Remember & Understand — test accurate recall of core definitions, principles, and main arguments.",
      apply:
        "Cognitive level: Apply & Analyze — test cause-and-effect, comparisons, trade-offs, spotting subtle errors, and applying concepts to slightly new examples.",
      case_study:
        "Cognitive level: Real-world Case Study & Synthesis — frame questions around realistic mini-scenarios, edge cases, or diagnostic problems where the learner must choose/justify the right approach based on the text.",
    };

    const lang =
      parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const profilePrompt = buildLearnerProfilePrompt(
      getLearnerProfile(),
      parsed.locale
    );

    const mistakesSection = mistakesBrief
      ? `\nLEARNER'S PREVIOUS WEAK SPOTS (design FRESH questions that re-test these exact concepts from new angles so the learner truly closes these gaps — do NOT just copy old wording verbatim):\n${mistakesBrief}\n`
      : "";

    const prompt = `Generate a high-quality ${parsed.count}-question study quiz in ${lang} grounded strictly in the provided excerpts from "${doc.title}".
${typeInstruction}
${bloomInstruction[parsed.bloomLevel]}
${profilePrompt}
${mistakesSection}
Rules:
- Markdown and LaTeX math ($...$) are supported in questions, options, hints, and explanations.
- For every question, provide a helpful short "hint" that nudges the learner without giving away the answer.
- Distractors in MCQ must be plausible and test real understanding (no silly/obvious throwaway options).
- Set accurate "unitIndex" and "unitLabel" from the excerpts.

Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "title": "Short quiz title",
  "questions": [
    {
      "id": "q1",
      "type": "mcq",
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Option A",
      "hint": "A brief clue pointing to the relevant principle",
      "explanation": "Clear explanation referencing the excerpt",
      "unitIndex": 1,
      "unitLabel": "Trang 1"
    }
  ]
}

SOURCE EXCERPTS:
${contextText}`;

    const { data: parsedQuiz } = await generateStructuredJson({
      model,
      repairModel: fastModel,
      prompt,
      schema: quizResponseSchema,
      expectedType: "object",
      temperature: 0.35,
      maxOutputTokens: 3200,
    });

    const questions: QuizQuestion[] = parsedQuiz.questions.map((q, idx) => ({
      id: q.id || `q${idx + 1}`,
      type: q.type,
      question: q.question,
      options: q.type === "mcq" ? q.options : undefined,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || "",
      hint: q.hint || "",
      bloomLevel: parsed.bloomLevel,
      unitIndex: q.unitIndex || parsed.startUnit,
      unitLabel: q.unitLabel || `Mục ${q.unitIndex || parsed.startUnit}`,
    }));

    const bloomTag =
      parsed.bloomLevel === "case_study"
        ? parsed.locale === "vi"
          ? "Tình huống"
          : "Case Study"
        : parsed.bloomLevel === "apply"
          ? parsed.locale === "vi"
            ? "Vận dụng"
            : "Apply"
          : parsed.locale === "vi"
            ? "Hiểu bài"
            : "Understand";

    const scopeLabel =
      resolvedScope === "mistakes"
        ? parsed.locale === "vi"
          ? `Vá lỗ hổng · ${bloomTag}`
          : `Remedial Weak Spots · ${bloomTag}`
        : resolvedScope === "notes"
          ? parsed.locale === "vi"
            ? `Ghi chú & Highlight · ${bloomTag}`
            : `My Notes & Highlights · ${bloomTag}`
          : resolvedScope === "book"
            ? parsed.locale === "vi"
              ? `Toàn bộ sách · ${bloomTag}`
              : `Whole Book · ${bloomTag}`
            : parsed.startUnit === parsed.endUnit || resolvedScope === "unit"
              ? `Mục ${parsed.startUnit} · ${bloomTag}`
              : `Mục ${parsed.startUnit}–${parsed.endUnit} · ${bloomTag}`;

    const quizId = createId("quiz");
    const now = Date.now();
    const record = {
      id: quizId,
      documentId: doc.id,
      title: parsedQuiz.title || `Quiz: ${scopeLabel}`,
      scopeLabel,
      questionsJson: JSON.stringify(questions),
      createdAt: now,
    };

    db.insert(schema.quizzes).values(record).run();

    return NextResponse.json(
      {
        quiz: {
          id: quizId,
          documentId: doc.id,
          title: record.title,
          scopeLabel,
          questions,
          attemptCount: 0,
          latestAttempt: null,
          createdAt: now,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate quiz";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
