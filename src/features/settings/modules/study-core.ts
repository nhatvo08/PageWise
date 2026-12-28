import { section, labels } from "../feature-fields";

export const studyCore = section(
  "study-core",
  "learning",
  42,
  labels(
    "Lõi tự học thuần (0-AI)",
    "Self-Study Core (0-AI)",
    "Chế độ tập trung không AI, ngữ nghĩa màu highlight, tín hiệu gửi AI và quiz cục bộ.",
    "AI-off focus mode, semantic highlight roles, AI study-signal bridging, and offline quiz defaults."
  ),
  {
    selfStudyFocusMode: {
      ...labels(
        "Chế độ Tự học thuần (Tắt AI)",
        "Self-Study Focus Mode (AI-Off)",
        "Ẩn các nút gọi AI để tập trung đọc, ghi chú, tạo thẻ và làm quiz hoàn toàn cục bộ.",
        "Hide AI action buttons to stay in a distraction-free, 0-AI active recall workflow."
      ),
      valueType: "boolean",
      defaultValue: false,
      keywords: "focus offline self study ai off zero token deterministic",
    },
    injectStudySignalsToAi: {
      ...labels(
        "Tự động gửi tín hiệu tự học cho AI",
        "Inject Study Signals into AI Chat",
        "Đính kèm tóm tắt ngắn về highlight Chưa hiểu/Trọng tâm, thẻ hay quên và khái niệm yếu vào Chat AI.",
        "Attach a compact summary of confusion/exam highlights, leech cards, and weak concepts to AI Chat."
      ),
      valueType: "boolean",
      defaultValue: true,
      keywords: "study signals flywheel bridge confusion exam focus leech context",
    },
    offlineQuizDefaultCount: {
      ...labels(
        "Số câu hỏi Quiz cục bộ mặc định",
        "Default offline quiz length",
        "Số câu hỏi được tạo tức thì từ Flashcards, Highlights và Concepts không cần AI.",
        "Number of questions generated locally from Flashcards, Highlights, and Concepts without AI."
      ),
      valueType: "number",
      min: 5,
      max: 30,
      defaultValue: 10,
      keywords: "offline quiz count deterministic practice",
    },
    highlightSemanticsJson: {
      ...labels(
        "Cấu hình vai trò 5 màu Highlight (JSON)",
        "Semantic Highlight Roles (JSON)",
        "Tùy biến vai trò & nhãn song ngữ cho 5 màu: yellow, blue, green, pink, purple.",
        "Customize semantic roles and bilingual labels for yellow, blue, green, pink, and purple highlights."
      ),
      valueType: "string",
      defaultValue: "",
      max: 4000,
      tier: "advanced",
      keywords: "highlight color semantic role definition confusion exam focus json",
    },
  }
);
