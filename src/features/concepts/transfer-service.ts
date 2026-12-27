import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import {
  recordLearningEvidence,
  recordMisconception,
} from "./evidence-service";
import type { ConceptItem } from "./schemas";

export interface TransferProbeQuestion {
  conceptId: string;
  conceptTitle: string;
  scenario: string;
  taskPrompt: string;
  rubric: string[];
  confusableHint?: string;
}

const aiTransferProbeSchema = z.object({
  scenario: z.string().min(10).max(900),
  taskPrompt: z.string().min(8).max(400),
  rubric: z.array(z.string().min(4).max(240)).min(2).max(4),
});

const aiTransferGradeSchema = z.object({
  score: z.number().min(0).max(1),
  passed: z.boolean(),
  feedback: z.string().min(4).max(800),
  misconceptionSummary: z.string().max(260).optional().default(""),
});

export const transferRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate"),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  }),
  z.object({
    action: z.literal("grade"),
    scenario: z.string().min(4).max(1200),
    taskPrompt: z.string().min(4).max(600),
    rubric: z.array(z.string()).max(6).optional().default([]),
    learnerAnswer: z.string().trim().min(2).max(4000),
    confidenceLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable().optional(),
    selfScore: z.number().min(0).max(1).nullable().optional(),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  }),
]);

export async function generateTransferProbe(opts: {
  conceptId: string;
  locale: "vi" | "en";
}): Promise<{ probe: TransferProbeQuestion; source: "ai" | "offline_template" }> {
  const db = getDb();
  const concept = db
    .select()
    .from(schema.concepts)
    .where(eq(schema.concepts.id, opts.conceptId))
    .get();
  if (!concept) throw new ApiError(404, "Concept not found");

  const confusableEdges = db
    .select()
    .from(schema.conceptEdges)
    .where(eq(schema.conceptEdges.sourceConceptId, concept.id))
    .all()
    .filter((e) => e.relationType === "confusable");
  const targetIds = confusableEdges.map((e) => e.targetConceptId);
  const confusableTitles =
    targetIds.length > 0
      ? db
          .select({ title: schema.concepts.title })
          .from(schema.concepts)
          .where(inArray(schema.concepts.id, targetIds))
          .all()
          .map((r) => r.title)
      : [];
  const confusableHint = confusableTitles[0];

  const aiTask = resolveAiTaskRuntime("quizGeneration", {
    documentId: concept.documentId,
    locale: opts.locale,
  });

  if (aiTask.config) {
    try {
      const model = createLanguageModelFromConfig(aiTask.config);
      const prompt =
        opts.locale === "vi"
          ? `Tạo 1 bài tập CHUYỂN GIAO TÌNH HUỐNG MỚI (Transfer Probe) để chứng thực người học thật sự vận dụng được khái niệm "${concept.title}" trong ngữ cảnh thực tế chưa từng xuất hiện nguyên văn trong sách.
Định nghĩa gốc: ${concept.shortDefinition || "(chưa có)"}
Trích nguồn: ${concept.sourceQuote || "(chưa có)"}${confusableHint ? `\nKhái niệm dễ nhầm cần phân biệt: ${confusableHint}` : ""}
Yêu cầu: Không nhắc lại đáp án trong đề bài; cung cấp 2-3 tiêu chí chấm ngắn gọn (rubric). Trả về JSON hợp lệ.`
          : `Create ONE novel transfer scenario (Transfer Probe) testing whether the learner can apply "${concept.title}" in an unseen real-world or edge-case context.
Core definition: ${concept.shortDefinition || "(none)"}
Source quote: ${concept.sourceQuote || "(none)"}${confusableHint ? `\nConfusable concept to distinguish: ${confusableHint}` : ""}
Rules: Never reveal the answer in the prompt; provide 2-3 concise grading rubric criteria. Return valid JSON.`;

      const { data } = await generateStructuredJson({
        model,
        providerType: aiTask.config.providerType,
        providerConfig: aiTask.config,
        prompt,
        schema: aiTransferProbeSchema,
        temperature: 0.4,
        maxOutputTokens: 900,
      });

      return {
        probe: {
          conceptId: concept.id,
          conceptTitle: concept.title,
          scenario: data.scenario,
          taskPrompt: data.taskPrompt,
          rubric: data.rubric,
          confusableHint,
        },
        source: "ai",
      };
    } catch {
      // Fall through cleanly to offline template
    }
  }

  // Deterministic offline template (0 tokens, works without AI provider)
  const probe: TransferProbeQuestion =
    opts.locale === "vi"
      ? {
          conceptId: concept.id,
          conceptTitle: concept.title,
          scenario: confusableHint
            ? `Hãy đặt "${concept.title}" vào một tình huống thực tế mới mà bạn tự nghĩ ra, và chỉ rõ tại sao "${confusableHint}" sẽ cho kết quả sai hoặc không phù hợp trong tình huống đó.`
            : `Hãy nghĩ một tình huống mới (không chép lại ví dụ trong tài liệu) đòi hỏi áp dụng "${concept.title}", đồng thời nêu 1 điều kiện biên khiến khái niệm này không còn áp dụng được.`,
          taskPrompt: `Trình bày tình huống, cách vận dụng "${concept.title}" và điều kiện giới hạn trong 3–5 câu.`,
          rubric: [
            `Giải thích đúng cơ chế cốt lõi của "${concept.title}" bằng lời của chính mình.`,
            "Tình huống vận dụng là ngữ cảnh mới, không chép nguyên văn định nghĩa.",
            confusableHint
              ? `Phân biệt rõ ranh giới giữa "${concept.title}" và "${confusableHint}".`
              : "Chỉ ra được ít nhất 1 ngoại lệ hoặc điều kiện biên.",
          ],
          confusableHint,
        }
      : {
          conceptId: concept.id,
          conceptTitle: concept.title,
          scenario: confusableHint
            ? `Place "${concept.title}" in a novel real-world scenario of your own design, and explain why "${confusableHint}" would fail or behave differently there.`
            : `Design a novel scenario (not copied from the source text) where "${concept.title}" is essential, and name 1 boundary condition where it breaks down.`,
          taskPrompt: `Explain the scenario, how "${concept.title}" applies, and its boundary condition in 3–5 sentences.`,
          rubric: [
            `Accurately expresses the core mechanism of "${concept.title}" in your own words.`,
            "Uses a genuinely new context rather than restating the definition verbatim.",
            confusableHint
              ? `Clearly distinguishes "${concept.title}" from "${confusableHint}".`
              : "Identifies at least one valid edge case or limitation.",
          ],
          confusableHint,
        };

  return { probe, source: "offline_template" };
}

export async function gradeTransferProbe(opts: {
  conceptId: string;
  scenario: string;
  taskPrompt: string;
  rubric: string[];
  learnerAnswer: string;
  confidenceLevel?: 1 | 2 | 3 | null;
  selfScore?: number | null;
  locale: "vi" | "en";
}): Promise<{
  score: number;
  passed: boolean;
  feedback: string;
  gradingMode: "ai" | "self_assessed";
  concept: ConceptItem | null;
}> {
  const db = getDb();
  const concept = db
    .select()
    .from(schema.concepts)
    .where(eq(schema.concepts.id, opts.conceptId))
    .get();
  if (!concept) throw new ApiError(404, "Concept not found");

  let score = 0;
  let passed = false;
  let feedback = "";
  let misconceptionSummary = "";
  let gradingMode: "ai" | "self_assessed" = "self_assessed";

  const aiTask = resolveAiTaskRuntime("quizGrading", {
    documentId: concept.documentId,
    locale: opts.locale,
  });

  if (opts.selfScore === undefined || opts.selfScore === null) {
    if (aiTask.config) {
      try {
        const model = createLanguageModelFromConfig(aiTask.config);
        const prompt =
          opts.locale === "vi"
            ? `Chấm bài chuyển giao (Transfer Probe) cho khái niệm "${concept.title}".
Định nghĩa chuẩn: ${concept.shortDefinition || "(dựa trên kiến thức chuẩn)"}
Tình huống: ${opts.scenario}
Yêu cầu: ${opts.taskPrompt}
Tiêu chí chấm: ${opts.rubric.join(" | ")}
Bài làm người học: """${opts.learnerAnswer}"""
Trả về JSON gồm score (0..1), passed (true khi score >= 0.7), feedback ngắn gọn và misconceptionSummary (rỗng nếu đạt).`
            : `Grade this Transfer Probe for concept "${concept.title}".
Core definition: ${concept.shortDefinition || "(use standard domain knowledge)"}
Scenario: ${opts.scenario}
Prompt: ${opts.taskPrompt}
Rubric: ${opts.rubric.join(" | ")}
Learner answer: """${opts.learnerAnswer}"""
Return JSON with score (0..1), passed (true if score >= 0.7), concise feedback, and misconceptionSummary (empty if passed).`;

        const { data } = await generateStructuredJson({
          model,
          providerType: aiTask.config.providerType,
          providerConfig: aiTask.config,
          prompt,
          schema: aiTransferGradeSchema,
          temperature: 0.1,
          maxOutputTokens: 700,
        });
        score = Math.max(0, Math.min(1, data.score));
        passed = score >= 0.7 && data.passed;
        feedback = data.feedback;
        misconceptionSummary = data.misconceptionSummary;
        gradingMode = "ai";
      } catch {
        // Fallback to self-assessment heuristic below
      }
    }
  }

  if (gradingMode === "self_assessed") {
    score =
      typeof opts.selfScore === "number"
        ? Math.max(0, Math.min(1, opts.selfScore))
        : opts.learnerAnswer.trim().length >= 40
          ? 0.8
          : 0.4;
    passed = score >= 0.7;
    feedback =
      opts.locale === "vi"
        ? passed
          ? "Đã ghi nhận lượt tự đối chiếu chuyển giao đạt chuẩn."
          : "Đã ghi nhận lượt chuyển giao chưa đạt — hãy đối chiếu lại với tiêu chí và nguồn gốc."
        : passed
          ? "Logged self-assessed transfer pass."
          : "Logged transfer gap — revisit the rubric and source passage.";
  }

  const ev = recordLearningEvidence({
    conceptId: concept.id,
    documentId: concept.documentId,
    courseId: concept.courseId,
    eventType: "transfer_probe",
    assisted: false,
    confidenceLevel: opts.confidenceLevel ?? null,
    outcomeScore: score,
    metadata: { gradingMode, scenario: opts.scenario.slice(0, 200) },
  });

  if (!passed) {
    recordMisconception({
      conceptId: concept.id,
      documentId: concept.documentId,
      patternSummary:
        misconceptionSummary.trim() ||
        (opts.locale === "vi"
          ? `Chưa vận dụng được "${concept.title}" sang tình huống mới`
          : `Failed to transfer "${concept.title}" to a novel scenario`),
      learnerBelief: opts.learnerAnswer.slice(0, 400),
      correctModel: (concept.shortDefinition || feedback).slice(0, 500),
      sourceType: "transfer",
      severity: score < 0.4 ? "high" : "medium",
    });
  }

  return {
    score,
    passed,
    feedback,
    gradingMode,
    concept: ev.concept,
  };
}
