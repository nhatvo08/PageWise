import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { recordLearningEvidence } from "@/features/concepts/server";
import { createKnowledgeClaim } from "@/features/memory/server";
import { recordCognitiveIndependenceEvent } from "@/features/epistemic/server";
import {
  generateBloomTaskSchema,
  submitBloomWorkSchema,
  type GenerateBloomTaskInput,
  type GeneratedHigherOrderTask,
  type HigherOrderStage,
  type HigherOrderSubmissionItem,
  type SubmitBloomWorkInput,
} from "./schemas";

const STAGE_TO_NUMBER: Record<HigherOrderStage, 5 | 6 | 7> = {
  analyze: 5,
  evaluate: 6,
  create: 7,
};

/**
 * Generates a structured Higher-Order Bloom task (Stage 5 Analyze, Stage 6
 * Evaluate, or Stage 7 Create) grounded in 1-5 selected learner concepts.
 * Works 100% deterministically offline with rich pedagogical rubrics.
 */
export function generateHigherOrderTask(
  raw: Omit<GenerateBloomTaskInput, "action"> & { action?: "generate" }
): GeneratedHigherOrderTask {
  const input = generateBloomTaskSchema.parse({ ...raw, action: "generate" });
  const db = getDb();
  const rows = db
    .select()
    .from(schema.concepts)
    .where(inArray(schema.concepts.id, input.conceptIds))
    .all();

  if (rows.length === 0) {
    throw new ApiError(404, "No matching concepts found for higher-order task");
  }

  const titles = rows.map((r) => r.title);
  const titleList = titles.join(" & ");
  const vi = input.locale === "vi";
  const stageNum = STAGE_TO_NUMBER[input.stage];

  if (input.stage === "analyze") {
    return {
      stage: "analyze",
      bloomStageNumber: stageNum,
      conceptIds: rows.map((r) => r.id),
      conceptTitles: titles,
      documentId: rows[0].documentId,
      courseId: rows[0].courseId ?? null,
      promptText: vi
        ? `[Bậc 5 · Phân tích] Hãy bóc tách cấu trúc nhân quả và so sánh đối chiếu giữa (${titleList}): (1) Biến số cốt lõi nào chi phối hành vi của từng khái niệm? (2) Chúng tương tác hoặc xung đột ở điểm nào? (3) Nêu 1 trường hợp biên làm gãy cơ chế thông thường.`
        : `[Stage 5 · Analyze] Deconstruct the causal structure and contrast (${titleList}): (1) Which core variables govern each concept? (2) Where do they interact or conflict? (3) Identify 1 boundary condition where the standard mechanism breaks.`,
      rubric: vi
        ? [
            "Chỉ ra đúng cơ chế nhân quả thay vì chỉ nhắc lại định nghĩa bề mặt",
            "Phân biệt sắc nét điểm giống/khác hoặc quan hệ phụ thuộc giữa các khái niệm",
            "Nêu rõ ít nhất 1 điều kiện biên / trường hợp phá vỡ quy luật",
            "Lập luận mạch lạc bằng lời của chính mình, không chép nguyên văn tài liệu",
          ]
        : [
            "Explains underlying causal mechanisms rather than restating definitions",
            "Sharp contrast or dependency analysis across the selected concepts",
            "Identifies at least 1 concrete boundary condition or failure mode",
            "Clear independent synthesis in own words",
          ],
    };
  }

  if (input.stage === "evaluate") {
    return {
      stage: "evaluate",
      bloomStageNumber: stageNum,
      conceptIds: rows.map((r) => r.id),
      conceptTitles: titles,
      documentId: rows[0].documentId,
      courseId: rows[0].courseId ?? null,
      promptText: vi
        ? `[Bậc 6 · Đánh giá] Giả sử một kỹ sư tuyên bố: "Chỉ cần áp dụng thuần túy ${titles[0]} cho mọi quy mô mà không cần đánh đổi." Hãy thẩm định tuyên bố này bằng các tiêu chí rõ ràng, vạch ra giả định ngầm và bảo vệ phán quyết của bạn trước phản biện đối lập.`
        : `[Stage 6 · Evaluate] Suppose a practitioner claims: "Applying ${titles[0]} uniformly works at every scale with no trade-offs." Audit this claim with explicit criteria, expose hidden assumptions, and defend your verdict against a Steelman counter-argument.`,
      rubric: vi
        ? [
            "Đặt ra tiêu chí đánh giá minh bạch (chi phí, độ bền, rủi ro, phạm vi)",
            "Chỉ rõ ít nhất 2 giả định ngầm hoặc điểm gãy của tuyên bố",
            "Đề cập và phản hồi công bằng với góc nhìn đối lập (Steelman)",
            "Đưa ra phán quyết rõ ràng kèm điều kiện áp dụng cụ thể",
          ]
        : [
            "Establishes explicit evaluation criteria (cost, durability, risk, scope)",
            "Surfaces at least 2 hidden assumptions or failure points",
            "Addresses the strongest opposing trade-off fairly (Steelman)",
            "Delivers a justified verdict with concrete boundary conditions",
          ],
    };
  }

  return {
    stage: "create",
    bloomStageNumber: stageNum,
    conceptIds: rows.map((r) => r.id),
    conceptTitles: titles,
    documentId: rows[0].documentId,
    courseId: rows[0].courseId ?? null,
    promptText: vi
      ? `[Bậc 7 · Sáng tạo] Tổng hợp các khái niệm (${titleList}) để thiết kế một mô hình, quy trình hoặc giải pháp mới cho một bài toán thực tế bạn tự chọn. Nêu rõ: (1) Kiến trúc/cơ chế đề xuất, (2) Lý do mỗi khái niệm đóng vai trò không thể thiếu, (3) Phép thử bác bỏ để kiểm chứng giải pháp của bạn.`
      : `[Stage 7 · Create] Synthesize (${titleList}) into an original design, model, or solution for a real problem of your choice. Specify: (1) Proposed architecture/mechanism, (2) Why each concept is load-bearing, (3) A falsifiable test that could disprove your design.`,
    rubric: vi
      ? [
          "Kết hợp hữu cơ các khái niệm thành giải pháp/mô hình mới chứ không ghép rời rạc",
          "Giải thích rõ vai trò nhân quả của từng khái niệm trong thiết kế",
          "Chỉ ra rõ đánh đổi và giới hạn của thiết kế tự tạo",
          "Đề xuất phép thử thực chứng / phản ví dụ để tự kiểm chứng",
        ]
      : [
          "Integrates concepts organically into a novel design or synthesis",
          "Justifies each concept's load-bearing role in the proposal",
          "Acknowledges design trade-offs and explicit limits",
          "Proposes a concrete falsifiable test to validate the creation",
        ],
  };
}

/**
 * Persists a Higher-Order Bloom submission with Metacognitive Self-Rubric Grading,
 * updates `learning_evidence_events` (tagged with `methodTag` & `bloomStage`),
 * records Cognitive Independence, and optionally promotes Creations into Claims.
 */
export function submitHigherOrderWork(
  raw: Omit<SubmitBloomWorkInput, "action"> & { action?: "submit" },
  nowMs = Date.now()
): HigherOrderSubmissionItem {
  const input = submitBloomWorkSchema.parse({ ...raw, action: "submit" });
  const db = getDb();
  const stageNum = STAGE_TO_NUMBER[input.stage];

  const maxRubricPoints = input.selfRubricScores.length * 2;
  const selfPoints = input.selfRubricScores.reduce((s, x) => s + x, 0);
  const rawSelfRatio = maxRubricPoints > 0 ? selfPoints / maxRubricPoints : 0;

  // Depth guardrail: ultra-short answers cannot claim 100% higher-order mastery
  const lengthFactor = Math.min(1, input.learnerResponse.trim().length / 120);
  const evaluatedScore = Number(
    Math.max(0, Math.min(1, rawSelfRatio * (0.65 + 0.35 * lengthFactor))).toFixed(3)
  );

  let linkedClaimId: string | null = null;
  if (input.promoteToClaim) {
    const firstSentence =
      input.learnerResponse
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .find((s) => s.length >= 10) ?? input.learnerResponse.slice(0, 240);
    const claim = createKnowledgeClaim({
      statement: firstSentence.slice(0, 1800),
      stance: "believe",
      confidence:
        input.selfConfidence === 3 ? 0.85 : input.selfConfidence === 2 ? 0.65 : 0.45,
      domainTag: `bloom-${input.stage}`,
      originDocumentId: input.documentId ?? null,
      conceptId: input.conceptIds[0] ?? null,
      sourceExcerpt: input.promptText.slice(0, 400),
      provenanceOrigin: "human",
      privacyMode: "standard",
    });
    linkedClaimId = claim.id;
  }

  const vi = input.locale === "vi";
  const feedbackMarkdown = vi
    ? `**Điểm tự thẩm định theo Rubric:** ${Math.round(evaluatedScore * 100)}% (${selfPoints}/${maxRubricPoints} điểm).${
        lengthFactor < 1
          ? " Lưu ý: bài viết còn khá ngắn cho bậc tư duy cao — hãy bổ sung thêm ví dụ biên hoặc cơ chế nhân quả."
          : " Độ sâu lập luận đạt ngưỡng tư duy bậc cao."
      }${linkedClaimId ? "\n\nĐã lưu luận điểm cốt lõi thành **Quan điểm cá nhân** trong Bộ nhớ Trí tuệ." : ""}`
    : `**Metacognitive Rubric Score:** ${Math.round(evaluatedScore * 100)}% (${selfPoints}/${maxRubricPoints} pts).${
        lengthFactor < 1
          ? " Note: response is relatively brief for higher-order synthesis — consider expanding causal steps and edge cases."
          : " Response depth meets higher-order synthesis threshold."
      }${linkedClaimId ? "\n\nCore thesis promoted into your **Personal Intellectual Memory** claims." : ""}`;

  const id = createId("ho");
  db.insert(schema.higherOrderSubmissions)
    .values({
      id,
      stage: input.stage,
      bloomStageNumber: stageNum,
      documentId: input.documentId ?? null,
      courseId: input.courseId ?? null,
      conceptIdsJson: JSON.stringify(input.conceptIds),
      promptText: input.promptText,
      rubricJson: JSON.stringify(input.rubric),
      learnerResponse: input.learnerResponse,
      selfRubricScoresJson: JSON.stringify(input.selfRubricScores),
      selfConfidence: input.selfConfidence ?? null,
      evaluatedScore,
      feedbackMarkdown,
      gradingMode: "self_rubric",
      linkedClaimId,
      provenanceOrigin: "human",
      createdAt: nowMs,
    })
    .run();

  // Record unassisted far-transfer evidence for each participating concept
  const concepts = db
    .select({
      id: schema.concepts.id,
      documentId: schema.concepts.documentId,
      courseId: schema.concepts.courseId,
    })
    .from(schema.concepts)
    .where(inArray(schema.concepts.id, input.conceptIds))
    .all();

  for (const c of concepts) {
    const evRes = recordLearningEvidence(
      {
        conceptId: c.id,
        documentId: c.documentId,
        courseId: input.courseId ?? c.courseId ?? undefined,
        eventType: "transfer_probe",
        assisted: false,
        confidenceLevel: input.selfConfidence ?? null,
        outcomeScore: evaluatedScore,
        metadata: {
          higherOrderSubmissionId: id,
          bloomStage: stageNum,
          methodTag: input.stage,
        },
      },
      nowMs
    );
    // Tag methodTag, bloomStage, and transferScope directly on the inserted evidence event
    db.update(schema.learningEvidenceEvents)
      .set({
        methodTag: input.stage,
        bloomStage: stageNum,
        transferScope: "far",
      })
      .where(inArray(schema.learningEvidenceEvents.id, [evRes.eventId]))
      .run();
  }

  recordCognitiveIndependenceEvent(
    {
      eventKind: "self_explanation",
      surface: "mastery",
      entityId: id,
      userChars: input.learnerResponse.length,
      aiChars: 0,
    },
    nowMs
  );

  return {
    id,
    stage: input.stage,
    bloomStageNumber: stageNum,
    conceptIds: input.conceptIds,
    promptText: input.promptText,
    rubric: input.rubric,
    learnerResponse: input.learnerResponse,
    selfRubricScores: input.selfRubricScores,
    selfConfidence: input.selfConfidence ?? null,
    evaluatedScore,
    feedbackMarkdown,
    gradingMode: "self_rubric",
    linkedClaimId,
    createdAt: nowMs,
  };
}

export function serializeHigherOrderRow(
  row: typeof schema.higherOrderSubmissions.$inferSelect
): HigherOrderSubmissionItem {
  return {
    id: row.id,
    stage: row.stage as HigherOrderStage,
    bloomStageNumber: row.bloomStageNumber,
    conceptIds: safeJsonParse<string[]>(row.conceptIdsJson, []),
    promptText: row.promptText,
    rubric: safeJsonParse<string[]>(row.rubricJson, []),
    learnerResponse: row.learnerResponse,
    selfRubricScores: safeJsonParse<number[]>(row.selfRubricScoresJson, []),
    selfConfidence:
      row.selfConfidence === 1 ||
      row.selfConfidence === 2 ||
      row.selfConfidence === 3
        ? row.selfConfidence
        : null,
    evaluatedScore: row.evaluatedScore,
    feedbackMarkdown: row.feedbackMarkdown,
    gradingMode: row.gradingMode as "ai" | "self_rubric",
    linkedClaimId: row.linkedClaimId,
    createdAt: row.createdAt,
  };
}
