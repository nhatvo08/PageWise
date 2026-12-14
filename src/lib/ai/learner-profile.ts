import { getDb, schema } from "@/db";

export type LearnerLevel = "beginner" | "intermediate" | "advanced";
export type ExplanationStyle = "concise" | "balanced" | "academic";

export interface LearnerProfile {
  level: LearnerLevel;
  style: ExplanationStyle;
  preserveEnglishTerms: boolean;
  customInstructions: string;
}

export const DEFAULT_LEARNER_PROFILE: LearnerProfile = {
  level: "intermediate",
  style: "balanced",
  preserveEnglishTerms: true,
  customInstructions: "",
};

export function getLearnerProfile(): LearnerProfile {
  try {
    const db = getDb();
    const rows = db.select().from(schema.appSettings).all();
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const rawLevel = map.get("learnerLevel");
    const level: LearnerLevel =
      rawLevel === "beginner" || rawLevel === "intermediate" || rawLevel === "advanced"
        ? rawLevel
        : DEFAULT_LEARNER_PROFILE.level;

    const rawStyle = map.get("explanationStyle");
    const style: ExplanationStyle =
      rawStyle === "concise" || rawStyle === "balanced" || rawStyle === "academic"
        ? rawStyle
        : DEFAULT_LEARNER_PROFILE.style;

    const rawPreserve = map.get("preserveEnglishTerms");
    const preserveEnglishTerms =
      rawPreserve === undefined ? DEFAULT_LEARNER_PROFILE.preserveEnglishTerms : rawPreserve === "true";

    const customInstructions = (map.get("customStudyInstructions") || "").trim().slice(0, 1200);

    return {
      level,
      style,
      preserveEnglishTerms,
      customInstructions,
    };
  } catch {
    return DEFAULT_LEARNER_PROFILE;
  }
}

export function buildLearnerProfilePrompt(
  profile: LearnerProfile,
  locale: "vi" | "en"
): string {
  if (locale === "vi") {
    const levelDesc: Record<LearnerLevel, string> = {
      beginner:
        "Trình độ người học: Cơ bản (người mới). Hãy giải thích từng bước từ nền tảng, tránh dùng thuật ngữ khó mà không giải thích, ưu tiên ví dụ trực quan gần gũi.",
      intermediate:
        "Trình độ người học: Trung cấp. Cân bằng giữa trực giác dễ hiểu và độ chính xác chuyên môn, chỉ rõ mối liên hệ giữa các khái niệm.",
      advanced:
        "Trình độ người học: Chuyên sâu. Đi thẳng vào bản chất, cơ chế, trade-off, ngoại lệ và chi tiết kỹ thuật/học thuật mà không lan man phần cơ bản.",
    };
    const styleDesc: Record<ExplanationStyle, string> = {
      concise:
        "Phong cách trình bày: Ngắn gọn, thực dụng, ưu tiên gạch đầu dòng súc tích, bảng so sánh và ý cốt lõi.",
      balanced:
        "Phong cách trình bày: Cân bằng, mạch lạc, kết hợp giải thích rõ ràng kèm 1 ví dụ minh họa cụ thể.",
      academic:
        "Phong cách trình bày: Học thuật chặt chẽ, định nghĩa chuẩn xác, lập luận logic và nêu rõ điều kiện/giới hạn áp dụng.",
    };
    const bilingual = profile.preserveEnglishTerms
      ? "Quy tắc song ngữ: Giải thích tự nhiên bằng Tiếng Việt nhưng GIỮ NGUYÊN các thuật ngữ chuyên ngành tiếng Anh quan trọng kèm trong ngoặc (ví dụ: 'hồi quy tuyến tính (linear regression)', 'bộ nhớ đệm (cache)') để người học đọc hiểu tài liệu gốc tốt hơn."
      : "";
    const custom = profile.customInstructions
      ? `Yêu cầu cá nhân hóa thêm từ người học: ${profile.customInstructions}`
      : "";

    return [
      "HỒ SƠ CÁ NHÂN HÓA NGƯỜI HỌC:",
      `- ${levelDesc[profile.level]}`,
      `- ${styleDesc[profile.style]}`,
      bilingual ? `- ${bilingual}` : "",
      custom ? `- ${custom}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const levelDesc: Record<LearnerLevel, string> = {
    beginner:
      "Learner level: Beginner. Build intuition step-by-step from fundamentals, define jargon, and use relatable analogies.",
    intermediate:
      "Learner level: Intermediate. Balance clear intuition with technical precision and highlight conceptual connections.",
    advanced:
      "Learner level: Advanced. Go straight into underlying mechanisms, trade-offs, edge cases, and rigorous analysis without over-explaining basics.",
  };
  const styleDesc: Record<ExplanationStyle, string> = {
    concise:
      "Style: Concise and practical—prefer crisp bullets, comparison tables, and high-yield takeaways.",
    balanced:
      "Style: Balanced and structured—combine clear explanation with a concrete illustrative example.",
    academic:
      "Style: Rigorous and academic—use precise definitions, logical derivation, and explicit assumptions/limitations.",
  };
  const custom = profile.customInstructions
    ? `Additional learner preference: ${profile.customInstructions}`
    : "";

  return [
    "LEARNER PERSONALIZATION PROFILE:",
    `- ${levelDesc[profile.level]}`,
    `- ${styleDesc[profile.style]}`,
    custom ? `- ${custom}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
