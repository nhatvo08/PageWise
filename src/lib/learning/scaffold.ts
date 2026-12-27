import type { LearningMode } from "@/contracts";

export type ScaffoldLevel = 1 | 2 | 3 | 4;

export interface ScaffoldConceptLite {
  id: string;
  title: string;
  masteryTier: string;
  scaffoldLevel: number;
  calibrationSamples: number;
  overconfidenceBias: number;
}

export interface ScaffoldMisconceptionLite {
  conceptTitle: string;
  patternSummary: string;
  correctModel: string;
}

export interface ScaffoldConfusablePair {
  sourceTitle: string;
  targetTitle: string;
  rationale: string;
}

export interface UnitScaffoldResolution {
  scaffoldLevel: ScaffoldLevel;
  primaryConceptId: string | null;
  primaryConceptTitle: string | null;
  hasActiveMisconception: boolean;
  hasIllusionRisk: boolean;
}

const TIER_PRIORITY: Record<string, number> = {
  fragile: 0,
  unseen: 1,
  practicing: 2,
  cram_ready: 3,
  verified: 4,
};

export function clampScaffoldLevel(raw: number): ScaffoldLevel {
  if (raw <= 1) return 1;
  if (raw === 2) return 2;
  if (raw === 3) return 3;
  return 4;
}

/**
 * Resolves the active unit's Fading Scaffold level (L4 -> L1) from its concepts and misconceptions.
 * - Active misconceptions elevate scaffolding to >= L3 so the learner gets concrete mental-model repair.
 * - Illusion of fluency (high confidence + repeated error) holds scaffolding at >= L2 (discrimination / counter-example).
 */
export function resolveUnitScaffoldContext(opts: {
  concepts: ScaffoldConceptLite[];
  activeMisconceptions: ScaffoldMisconceptionLite[];
}): UnitScaffoldResolution {
  const { concepts, activeMisconceptions } = opts;
  const hasActiveMisconception = activeMisconceptions.length > 0;
  const hasIllusionRisk = concepts.some(
    (c) => c.calibrationSamples >= 5 && c.overconfidenceBias > 0.2
  );

  if (concepts.length === 0) {
    return {
      scaffoldLevel: 4,
      primaryConceptId: null,
      primaryConceptTitle: null,
      hasActiveMisconception,
      hasIllusionRisk,
    };
  }

  const sorted = [...concepts].sort((a, b) => {
    const pa = TIER_PRIORITY[a.masteryTier] ?? 2;
    const pb = TIER_PRIORITY[b.masteryTier] ?? 2;
    if (pa !== pb) return pa - pb;
    return b.scaffoldLevel - a.scaffoldLevel;
  });

  const primary = sorted[0];
  let level = clampScaffoldLevel(primary.scaffoldLevel);

  if (hasActiveMisconception && level < 3) {
    level = 3;
  } else if (hasIllusionRisk && level < 2) {
    level = 2;
  }

  return {
    scaffoldLevel: level,
    primaryConceptId: primary.id,
    primaryConceptTitle: primary.title,
    hasActiveMisconception,
    hasIllusionRisk,
  };
}

export function buildScaffoldPromptBlock(opts: {
  locale: "vi" | "en";
  scaffoldLevel: ScaffoldLevel;
  learningMode: LearningMode;
  retrievalFirst: boolean;
  escapeHatch: boolean;
  unitConcepts: ScaffoldConceptLite[];
  activeMisconceptions: ScaffoldMisconceptionLite[];
  confusablePairs: ScaffoldConfusablePair[];
}): string {
  const {
    locale,
    scaffoldLevel,
    learningMode,
    retrievalFirst,
    escapeHatch,
    unitConcepts,
    activeMisconceptions,
    confusablePairs,
  } = opts;

  if (!retrievalFirst && !escapeHatch) return "";

  const conceptNames = unitConcepts
    .slice(0, 6)
    .map((c) => `${c.title} [${c.masteryTier}, L${c.scaffoldLevel}]`)
    .join("; ");

  const miscLines = activeMisconceptions
    .slice(0, 4)
    .map(
      (m) =>
        `- ${m.conceptTitle}: ${m.patternSummary}${m.correctModel ? ` → ${m.correctModel}` : ""}`
    )
    .join("\n");

  const confusableLines = confusablePairs
    .slice(0, 4)
    .map(
      (p) =>
        `- ${p.sourceTitle} ↔ ${p.targetTitle}${p.rationale ? ` (${p.rationale})` : ""}`
    )
    .join("\n");

  if (escapeHatch) {
    if (locale === "vi") {
      return `\n\nCHẾ ĐỘ THOÁT NHANH — GIẢI THÍCH THẲNG (ESCAPE HATCH):
- Người học đã chủ động yêu cầu giải thích trực tiếp ("Tôi chưa biết — giải thích thẳng"). KHÔNG giữ lại đáp án và KHÔNG hỏi ngược trước khi giải thích.
- Trình bày giải thích rõ ràng, súc tích, có ví dụ cụ thể và trích dẫn nguồn [[unit:...]].
- Kết thúc bằng ĐÚNG 1 câu kiểm tra nhanh (1 dòng) để người học tự xác nhận lại hiểu biết (lượt này đã được ghi nhận là lượt có hỗ trợ, chưa tính vào mastery).${
        miscLines ? `\n- Ngộ nhận cần đặc biệt làm rõ:\n${miscLines}` : ""
      }`;
    }
    return `\n\nDIRECT EXPLANATION ESCAPE HATCH:
- The learner explicitly requested a direct explanation ("I don't know yet — explain directly"). Do NOT withhold the answer or force a quiz turn first.
- Deliver a crisp, clear explanation with a concrete example and grounded [[unit:...]] citations.
- End with ONE short 1-line understanding check (this turn is logged as assisted and does not count as unassisted mastery).${
      miscLines ? `\n- Active misconceptions to clarify explicitly:\n${miscLines}` : ""
    }`;
  }

  const levelGuideVi: Record<ScaffoldLevel, string> = {
    4: "CẤP L4 (Trực quan & Xây mô hình tư duy): Trước tiên mời người học thử dự đoán ngắn (1 câu) nếu họ chưa đưa ra nỗ lực nào; khi giải thích, ưu tiên phép ẩn dụ/ví dụ trực quan từng bước bám nguồn [[unit:...]], rồi chốt bằng 1 câu hỏi kiểm tra ngay.",
    3: "CẤP L3 (Khung gợi ý & Manh mối): KHÔNG giải trọn gói ngay ở lượt đầu. Chỉ đưa 1 khung cấu trúc ngắn hoặc 1 manh mối hẹp kèm trích dẫn [[unit:...]] và yêu cầu người học tự điền bước lập luận cốt lõi.",
    2: "CẤP L2 (Socratic & Phản ví dụ): KHÔNG đưa gợi ý đáp án. Đặt 1 câu hỏi phân biệt sắc bén với khái niệm dễ nhầm lẫn hoặc đưa 1 phản ví dụ/trường hợp biên để người học tự bảo vệ lập luận.",
    1: "CẤP L1 (Rút lui hoàn toàn — Chứng thực): Tuyệt đối KHÔNG gợi ý hay nhắc lại định nghĩa. Đưa 1 tình huống chuyển giao mới hoàn toàn và chấm thẳng năng lực truy xuất độc lập của người học.",
  };

  const levelGuideEn: Record<ScaffoldLevel, string> = {
    4: "LEVEL L4 (Intuitive Mental Model): First invite a quick 1-sentence prediction if the learner has not attempted yet; when explaining, use concrete analogies and worked examples grounded in [[unit:...]], then close with 1 immediate check.",
    3: "LEVEL L3 (Cued Recall): Do NOT give the full answer upfront. Provide only a brief structural skeleton or 1 narrow clue with [[unit:...]] citation and ask the learner to fill in the core reasoning.",
    2: "LEVEL L2 (Socratic & Counter-Example): Give ZERO answer hints. Ask 1 sharp discrimination question against a confusable concept or pose a boundary counter-example for the learner to defend.",
    1: "LEVEL L1 (Full Fading — Unassisted Proof): Give ZERO hints or definition reminders. Present a novel transfer scenario and evaluate the learner's independent recall directly.",
  };

  const modeNoteVi =
    learningMode === "exam_cram"
      ? "Chế độ đang bật: Ôn thi cấp tốc (ưu tiên bẫy đề thi, điểm dễ mất điểm và tốc độ vá lỗ hổng)."
      : "Chế độ đang bật: Học sâu dài hạn (ưu tiên mô hình tư duy bền vững và khả năng chuyển giao sang bối cảnh mới).";

  const modeNoteEn =
    learningMode === "exam_cram"
      ? "Active mode: Exam Cram (prioritize exam traps, high-yield distinctions, and rapid gap patching)."
      : "Active mode: Deep Mastery (prioritize durable mental models and novel-context transfer).";

  if (locale === "vi") {
    return `\n\nCHÍNH SÁCH SƯ PHẠM — GIÁM KHẢO TRƯỚC, NGƯỜI GIẢNG SAU (FADING SCAFFOLD L${scaffoldLevel}):
- ${levelGuideVi[scaffoldLevel]}
- ${modeNoteVi}
- Nếu người học đã cố gắng trả lời ở lượt hiện tại: chấm thẳng phần đúng/sai trước, chỉ rõ lỗ hổng lập luận nếu có.${
      conceptNames ? `\n- Khái niệm tại mục này: ${conceptNames}` : ""
    }${miscLines ? `\n- Ngộ nhận hệ thống đang mở (ưu tiên kiểm tra lại):\n${miscLines}` : ""}${
      confusableLines ? `\n- Cặp khái niệm dễ nhầm lẫn:\n${confusableLines}` : ""
    }`;
  }

  return `\n\nPEDAGOGICAL POLICY — EXAMINER FIRST, TEACHER SECOND (FADING SCAFFOLD L${scaffoldLevel}):
- ${levelGuideEn[scaffoldLevel]}
- ${modeNoteEn}
- If the learner already submitted an attempt in this turn: grade what is right/wrong first and pinpoint any reasoning gap.${
    conceptNames ? `\n- Concepts in this unit: ${conceptNames}` : ""
  }${miscLines ? `\n- Active misconceptions to probe:\n${miscLines}` : ""}${
    confusableLines ? `\n- Easily confused concept pairs:\n${confusableLines}` : ""
  }`;
}
