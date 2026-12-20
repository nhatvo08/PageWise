import { matchRegisteredSlashCommand, slashCommandRegistry } from "@/core";
import type { ChatRuntimeOptions } from "./types";

export interface SlashCommandDef {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  runtimePatch?: Partial<ChatRuntimeOptions>;
  overrideScope?: "unit" | "book";
  capturePageIfPossible?: boolean;
  buildPrompt: (arg: string, locale: "vi" | "en", currentUnit: number) => string;
}

export const SLASH_COMMANDS: readonly SlashCommandDef[] = [
  {
    id: "explain-page",
    command: "/explain-page",
    labelVi: "Giải thích trang hiện tại",
    labelEn: "Explain current page",
    descVi: "Phân tích sâu trang đang mở (tự kèm ảnh trang nếu là PDF Vision)",
    descEn: "Deeply explain the current page (auto-captures PDF page if Vision enabled)",
    overrideScope: "unit",
    capturePageIfPossible: true,
    buildPrompt: (arg, locale, unit) =>
      locale === "vi"
        ? `Hãy giải thích rõ ràng, có cấu trúc toàn bộ nội dung, biểu đồ và công thức chính trên trang ${unit} hiện tại.${arg ? ` Tập trung thêm vào: ${arg}` : ""}`
        : `Explain clearly and systematically the key ideas, diagrams, and formulas on current page ${unit}.${arg ? ` Focus especially on: ${arg}` : ""}`,
  },
  {
    id: "summarize",
    command: "/summarize",
    labelVi: "Tóm tắt có cấu trúc",
    labelEn: "Structured summary",
    descVi: "Tóm tắt luận điểm chính, công thức và ý cốt lõi kèm trích dẫn",
    descEn: "Summarize main arguments, formulas, and takeaways with citations",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tóm tắt có cấu trúc (ý chính, từ khóa, kết luận quan trọng) kèm trích dẫn trang.${arg ? ` Phạm vi/chủ đề: ${arg}` : ""}`
        : `Provide a structured summary (key takeaways, core terms, conclusions) with page citations.${arg ? ` Focus: ${arg}` : ""}`,
  },
  {
    id: "translate",
    command: "/translate",
    labelVi: "Dịch thuật chuẩn ngữ cảnh",
    labelEn: "Context-aware translation",
    descVi: "Dịch trang/đoạn hiện tại mượt mà, giữ nguyên thuật ngữ & công thức",
    descEn: "Translate cleanly while preserving technical terms & formulas",
    overrideScope: "unit",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy dịch nội dung trang/đoạn hiện tại sang ${arg || "tiếng Việt"} thật tự nhiên, chính xác, giữ nguyên các thuật ngữ chuyên ngành quan trọng và công thức toán học.`
        : `Translate the current page/passage into ${arg || "English"} naturally and accurately, preserving key technical terms and math formulas.`,
  },
  {
    id: "compare",
    command: "/compare",
    labelVi: "So sánh bằng bảng",
    labelEn: "Comparison table",
    descVi: "So sánh các khái niệm/phương pháp bằng bảng đối chiếu trực quan",
    descEn: "Compare concepts or sections in a clear side-by-side table",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy lập bảng so sánh chi tiết (tiêu chí, điểm giống, điểm khác, khi nào nên dùng) kèm trích dẫn trang${arg ? ` cho: ${arg}` : " cho các khái niệm chính trong ngữ cảnh hiện tại"}.`
        : `Create a detailed comparison table (criteria, similarities, differences, when to use) with page citations${arg ? ` for: ${arg}` : " for the main concepts in the current context"}.`,
  },
  {
    id: "note",
    command: "/note",
    labelVi: "Soạn ghi chú",
    labelEn: "Draft a note",
    descVi: "Tạo bản nháp từ tài liệu để xem và lưu",
    descEn: "Draft a note from the document for review",
    runtimePatch: { agenticTools: true, webSearch: false, codeExecution: false, urlContext: false },
    buildPrompt: (arg, locale, unit) =>
      locale === "vi"
        ? `Hãy tạo ghi chú học tập về ${arg || `trang ${unit}`}. Gọi propose_create_note kèm nội dung Markdown đầy đủ, nguồn và câu hỏi tự kiểm tra.`
        : `Create a study note about ${arg || `unit ${unit}`}. Call propose_create_note with complete Markdown, sources and self-check questions.`,
  },
  {
    id: "flashcards",
    command: "/flashcards",
    labelVi: "Đề xuất thẻ ghi nhớ (Action Card)",
    labelEn: "Propose flashcards (Action Card)",
    descVi: "AI tạo bộ 4-5 thẻ Flashcard chất lượng cao để bạn lưu 1 chạm",
    descEn: "Draft 4-5 high-yield flashcards as a 1-click Action Card",
    overrideScope: "unit",
    buildPrompt: (arg, locale, unit) =>
      locale === "vi"
        ? `Hãy tạo 4–5 thẻ ghi nhớ (Flashcards) bám sát trang ${unit} hiện tại${arg ? ` về chủ đề "${arg}"` : ""} và gọi công cụ propose_create_flashcards để tôi duyệt lưu 1 chạm.`
        : `Create 4–5 high-yield flashcards grounded in current page ${unit}${arg ? ` focusing on "${arg}"` : ""} and call propose_create_flashcards so I can approve and save them in 1 click.`,
  },
  {
    id: "quiz",
    command: "/quiz",
    labelVi: "Kiểm tra nhanh 3 câu hỏi",
    labelEn: "Quick 3-question quiz",
    descVi: "Tạo 3 câu trắc nghiệm/tự luận ngắn kiểm tra mức độ hiểu bài",
    descEn: "Generate 3 quick self-check questions with explanations",
    overrideScope: "unit",
    buildPrompt: (arg, locale, unit) =>
      locale === "vi"
        ? `Hãy tạo 3 câu hỏi tự kiểm tra nhanh (từ cơ bản đến vận dụng) dựa trên trang ${unit}${arg ? ` về "${arg}"` : ""}. Chưa vội lộ đáp án — hãy chờ tôi trả lời trước.`
        : `Generate 3 quick self-check questions (basic to applied) based on page ${unit}${arg ? ` on "${arg}"` : ""}. Wait for my attempt before revealing answers.`,
  },
  {
    id: "diagram",
    command: "/diagram",
    labelVi: "Vẽ sơ đồ Mermaid trực quan",
    labelEn: "Draw Mermaid diagram",
    descVi: "Trực quan hóa quy trình hoặc cấu trúc khái niệm bằng sơ đồ Mermaid",
    descEn: "Visualize workflows or concept hierarchies with a Mermaid diagram",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy vẽ một sơ đồ Mermaid (flowchart hoặc mindmap) trực quan hóa ${arg || "cấu trúc và mối liên hệ các khái niệm trong ngữ cảnh hiện tại"}, kèm giải thích ngắn gọn.`
        : `Draw a clean Mermaid diagram (flowchart or mindmap) visualizing ${arg || "the structure and relationships of concepts in the current context"}, followed by a brief explanation.`,
  },
  {
    id: "web",
    command: "/web",
    labelVi: "Tra cứu Web đối chiếu",
    labelEn: "Web search & verify",
    descVi: "Bật Native Web Search để đối chiếu tài liệu với thông tin mới nhất",
    descEn: "Enable native Web Search to verify or enrich with latest web sources",
    runtimePatch: { webSearch: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tìm kiếm trên web để đối chiếu và bổ sung thông tin mới nhất liên quan đến: ${arg || "chủ đề trang đang đọc"}, phân biệt rõ nguồn từ tài liệu và nguồn web.`
        : `Search the web to verify and enrich with up-to-date information regarding: ${arg || "the current page topic"}, clearly distinguishing document content from web sources.`,
  },
];

// Register built-in slash commands into the core plugin socket (idempotent for HMR/tests).
for (const cmd of SLASH_COMMANDS) {
  if (!slashCommandRegistry.has(cmd.id)) {
    slashCommandRegistry.register({
      id: cmd.id,
      command: cmd.command,
      surfaces: ["reader", "standalone"],
      labelVi: cmd.labelVi,
      labelEn: cmd.labelEn,
      descVi: cmd.descVi,
      descEn: cmd.descEn,
      runtimePatch: cmd.runtimePatch as Record<string, unknown> | undefined,
      overrideScope: cmd.overrideScope,
      capturePageIfPossible: cmd.capturePageIfPossible,
      buildPrompt: cmd.buildPrompt,
    });
  }
}

export function matchSlashCommand(rawInput: string): {
  cmd: SlashCommandDef;
  arg: string;
} | null {
  const hit = matchRegisteredSlashCommand(rawInput, "reader");
  if (!hit) return null;
  const builtin = SLASH_COMMANDS.find((c) => c.id === hit.cmd.id);
  return { cmd: builtin ?? (hit.cmd as unknown as SlashCommandDef), arg: hit.arg };
}
