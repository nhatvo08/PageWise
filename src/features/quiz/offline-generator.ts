import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId } from "@/lib/utils";
import { formatClozeFront, hasClozeSyntax } from "@/lib/learning/cloze";
import { extractTermAndDefinition } from "@/lib/learning/highlight-to-card";
import type { OfflineQuizInput, QuizQuestion } from "./schemas";

interface StudyCandidate {
  kind: "flashcard" | "concept" | "highlight";
  prompt: string;
  answer: string;
  explanation: string;
  sourceQuote: string;
  unitIndex: number;
  unitLabel: string;
  isCloze?: boolean;
  term?: string;
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function extractFirstClozeAnswer(front: string): string | null {
  const m = front.match(/\{\{c\d+::([^:}]+)(?:::[^}]+)?\}\}/i);
  return m?.[1]?.trim() || null;
}

function selectSmartDistractors(
  correctAnswer: string,
  pool: string[],
  desired = 3
): string[] {
  const normCorrect = correctAnswer.trim().toLowerCase();
  const seen = new Set<string>([normCorrect]);
  const candidates: Array<{ text: string; dist: number }> = [];

  for (const raw of pool) {
    const clean = cleanText(raw).slice(0, 220);
    const norm = clean.toLowerCase();
    if (!clean || clean.length < 2 || seen.has(norm)) continue;
    if (norm.includes(normCorrect) || normCorrect.includes(norm)) continue;
    seen.add(norm);
    // Prioritize distractors with similar character length so the correct option doesn't stand out
    const dist = Math.abs(clean.length - correctAnswer.length);
    candidates.push({ text: clean, dist });
  }

  candidates.sort((a, b) => a.dist - b.dist);
  return candidates.slice(0, desired).map((c) => c.text);
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const out = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function loadCourseDistractorPool(
  db: ReturnType<typeof getDb>,
  documentId: string
): string[] {
  const pool: string[] = [];
  const memberships = db
    .select({ courseId: schema.courseDocuments.courseId })
    .from(schema.courseDocuments)
    .where(eq(schema.courseDocuments.documentId, documentId))
    .all();

  if (memberships.length === 0) return pool;
  const courseIds = memberships.map((m) => m.courseId);
  const siblingDocs = db
    .select({ documentId: schema.courseDocuments.documentId })
    .from(schema.courseDocuments)
    .where(inArray(schema.courseDocuments.courseId, courseIds))
    .all()
    .map((d) => d.documentId)
    .filter((id) => id !== documentId);

  if (siblingDocs.length === 0) return pool;

  const siblingConcepts = db
    .select({
      title: schema.concepts.title,
      shortDefinition: schema.concepts.shortDefinition,
    })
    .from(schema.concepts)
    .where(inArray(schema.concepts.documentId, siblingDocs.slice(0, 6)))
    .all();

  for (const c of siblingConcepts.slice(0, 30)) {
    if (c.shortDefinition.trim()) pool.push(c.shortDefinition.trim());
    else if (c.title.trim()) pool.push(c.title.trim());
  }
  return pool;
}

interface CandidatePool {
  db: ReturnType<typeof getDb>;
  input: OfflineQuizInput;
  unitFilter: number | null;
  candidates: StudyCandidate[];
  distractorPool: string[];
}

function addFlashcards(pool: CandidatePool) {
  const { db, input, unitFilter, candidates, distractorPool } = pool;
  const { locale } = input;
  const cards = db
    .select()
    .from(schema.flashcards)
    .where(eq(schema.flashcards.documentId, input.documentId))
    .all();

  for (const c of cards) {
    if (c.cardType === "image_occlusion") continue;
    const isCloze = c.cardType === "cloze" || hasClozeSyntax(c.front);
    const clozeAnswer = isCloze ? extractFirstClozeAnswer(c.front) : null;
    const answer = cleanText(clozeAnswer || c.back);
    if (answer.length >= 2) distractorPool.push(answer);
    if (unitFilter !== null && c.unitIndex !== unitFilter) continue;

    const prompt = isCloze
      ? `${locale === "vi" ? "Điền vào chỗ trống" : "Fill in the blank"}: ${formatClozeFront(c.front)}`
      : cleanText(c.front);
    if (prompt.length < 4 || answer.length < 1) continue;

    candidates.push({
      kind: "flashcard",
      prompt,
      answer,
      explanation: cleanText(c.back),
      sourceQuote: cleanText(c.front).slice(0, 360),
      unitIndex: c.unitIndex || 1,
      unitLabel: c.unitLabel || (locale === "vi" ? `Mục ${c.unitIndex || 1}` : `Unit ${c.unitIndex || 1}`),
      isCloze,
    });
  }
}

function addConcepts(pool: CandidatePool) {
  const { db, input, unitFilter, candidates, distractorPool } = pool;
  const { locale } = input;
  const concepts = db
    .select()
    .from(schema.concepts)
    .where(eq(schema.concepts.documentId, input.documentId))
    .all();

  for (const c of concepts) {
    const def = cleanText(c.shortDefinition || c.sourceQuote || "");
    if (def.length >= 4) distractorPool.push(def);
    if (unitFilter !== null && c.unitIndex !== unitFilter) continue;
    if (!c.title.trim() || def.length < 4) continue;

    candidates.push({
      kind: "concept",
      term: cleanText(c.title),
      prompt:
        locale === "vi"
          ? `Khái niệm "${cleanText(c.title)}" được hiểu chính xác nhất là gì?`
          : `What best defines the concept "${cleanText(c.title)}"?`,
      answer: def.slice(0, 240),
      explanation: def,
      sourceQuote: cleanText(c.sourceQuote || def).slice(0, 360),
      unitIndex: c.unitIndex || 1,
      unitLabel: locale === "vi" ? `Mục ${c.unitIndex || 1}` : `Unit ${c.unitIndex || 1}`,
    });
  }
}

function addHighlights(pool: CandidatePool) {
  const { db, input, unitFilter, candidates, distractorPool } = pool;
  const { locale } = input;
  const highlights = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, input.documentId))
    .all();

  // Prioritize blue (definition) & purple (exam_focus) & yellow (key_point)
  const colorWeight: Record<string, number> = {
    purple: 0,
    blue: 1,
    yellow: 2,
    green: 3,
    pink: 4,
  };
  highlights.sort(
    (a, b) => (colorWeight[a.color] ?? 5) - (colorWeight[b.color] ?? 5)
  );

  for (const h of highlights) {
    const text = cleanText(h.selectedText);
    if (text.length < 8) continue;
    const extracted = extractTermAndDefinition(text, h.note);
    if (extracted.definition.length >= 4) {
      distractorPool.push(extracted.definition.slice(0, 220));
    }
    if (unitFilter !== null && h.unitIndex !== unitFilter) continue;

    const prompt = h.note?.trim()
      ? h.note.trim()
      : extracted.matchedPattern
        ? locale === "vi"
          ? `Theo tài liệu, "${extracted.term}" là gì?`
          : `According to the source, what is "${extracted.term}"?`
        : locale === "vi"
          ? `Tóm tắt ý cốt lõi về "${extracted.term}" từ đoạn đánh dấu:`
          : `Summarize the core point about "${extracted.term}" from the highlighted passage:`;

    candidates.push({
      kind: "highlight",
      term: extracted.term,
      prompt,
      answer: extracted.definition.slice(0, 240),
      explanation: text.slice(0, 420),
      sourceQuote: text.slice(0, 360),
      unitIndex: h.unitIndex || 1,
      unitLabel: h.unitLabel || (locale === "vi" ? `Mục ${h.unitIndex || 1}` : `Unit ${h.unitIndex || 1}`),
    });
  }
}

export function generateOfflineQuiz(input: OfflineQuizInput) {
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, input.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const locale = input.locale;
  const sourceSet = new Set(input.sources);
  const unitFilter = input.scope === "unit" && input.unitIndex ? input.unitIndex : null;

  const candidates: StudyCandidate[] = [];
  const distractorPool: string[] = [];

  const pool = { db, input, unitFilter, candidates, distractorPool };
  if (sourceSet.has("flashcards")) addFlashcards(pool);
  if (sourceSet.has("concepts")) addConcepts(pool);
  if (sourceSet.has("highlights")) addHighlights(pool);

  if (candidates.length === 0) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Chưa đủ Flashcards, Highlights hoặc Concepts trong phạm vi này để tạo Quiz cục bộ. Hãy đánh dấu vài đoạn hoặc tạo thẻ trước."
        : "Not enough Flashcards, Highlights, or Concepts in this scope to build an offline quiz. Highlight a few passages or add cards first."
    );
  }

  if (distractorPool.length < 4) {
    distractorPool.push(...loadCourseDistractorPool(db, input.documentId));
  }

  const questions: QuizQuestion[] = [];
  const usedPrompts = new Set<string>();

  for (let i = 0; i < candidates.length && questions.length < input.count; i++) {
    const cand = candidates[i];
    const normPrompt = cand.prompt.toLowerCase();
    if (usedPrompts.has(normPrompt)) continue;
    usedPrompts.add(normPrompt);

    const qId = `q-off-${questions.length + 1}`;
    const wantMcq =
      input.quizType === "mcq" ||
      (input.quizType === "mixed" && questions.length % 3 !== 2);

    if (wantMcq) {
      const distractors = selectSmartDistractors(cand.answer, distractorPool, 3);
      if (distractors.length >= 2) {
        const options = deterministicShuffle(
          [cand.answer, ...distractors],
          `${doc.id}:${qId}:${cand.answer}`
        );
        questions.push({
          id: qId,
          type: "mcq",
          question: cand.prompt,
          options,
          correctAnswer: cand.answer,
          explanation: cand.explanation,
          sourceQuote: cand.sourceQuote,
          sourceVerified: true,
          bloomLevel: "understand",
          unitIndex: cand.unitIndex,
          unitLabel: cand.unitLabel,
        });
        continue;
      }

      // True/False fallback when fewer than 2 distractors exist
      if (cand.term && cand.answer.length >= 8) {
        const isTrueStatement = questions.length % 2 === 0;
        const altAnswer = distractorPool.find(
          (d) => d.toLowerCase() !== cand.answer.toLowerCase() && d.length >= 8
        );
        const useFalse = !isTrueStatement && Boolean(altAnswer);
        const statementBody = useFalse ? altAnswer! : cand.answer;
        const trueLabel = locale === "vi" ? "Đúng" : "True";
        const falseLabel = locale === "vi" ? "Sai" : "False";

        questions.push({
          id: qId,
          type: "mcq",
          question:
            locale === "vi"
              ? `Đúng hay Sai: "${cand.term}" — ${statementBody}`
              : `True or False: "${cand.term}" — ${statementBody}`,
          options: [trueLabel, falseLabel],
          correctAnswer: useFalse ? falseLabel : trueLabel,
          explanation: cand.explanation,
          sourceQuote: cand.sourceQuote,
          sourceVerified: true,
          bloomLevel: "understand",
          unitIndex: cand.unitIndex,
          unitLabel: cand.unitLabel,
        });
        continue;
      }
    }

    // Open-ended / Cloze Recall question with verified source quote for Rubric Self-Grade
    questions.push({
      id: qId,
      type: "open",
      question: cand.prompt,
      correctAnswer: cand.answer,
      explanation: cand.explanation,
      sourceQuote: cand.sourceQuote,
      sourceVerified: true,
      bloomLevel: cand.isCloze ? "understand" : "apply",
      unitIndex: cand.unitIndex,
      unitLabel: cand.unitLabel,
    });
  }

  const scopeLabel =
    unitFilter !== null
      ? locale === "vi"
        ? `Mục ${unitFilter} (Cục bộ)`
        : `Unit ${unitFilter} (Offline)`
      : locale === "vi"
        ? "Toàn tài liệu (0-AI)"
        : "Whole Document (0-AI)";

  const title =
    locale === "vi"
      ? `Quiz cục bộ (${questions.length} câu) — ${doc.title.slice(0, 48)}`
      : `Offline Quiz (${questions.length} Q) — ${doc.title.slice(0, 48)}`;

  const quizId = createId("quiz");
  const now = Date.now();
  db.insert(schema.quizzes)
    .values({
      id: quizId,
      documentId: doc.id,
      title,
      scopeLabel,
      sourceType: "deterministic",
      questionsJson: JSON.stringify(questions),
      createdAt: now,
    })
    .run();

  return {
    id: quizId,
    documentId: doc.id,
    title,
    scopeLabel,
    sourceType: "deterministic" as const,
    questions,
    attemptCount: 0,
    latestAttempt: null,
    createdAt: now,
  };
}
