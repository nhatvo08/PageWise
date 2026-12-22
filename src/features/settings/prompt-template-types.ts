/**
 * Client-safe Prompt Template Override catalog & variable interpolation helper.
 */

export type PromptTemplateTaskId =
  | "summary"
  | "flashcards"
  | "quiz"
  | "mindmap"
  | "studioAudio"
  | "studyCoach"
  | "noteAi";

export interface PromptTemplateDescriptor {
  readonly id: PromptTemplateTaskId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly structuredOutput: boolean;
  readonly variables: readonly string[];
  readonly defaultTemplateVi: string;
  readonly defaultTemplateEn: string;
}

export const PROMPT_TEMPLATE_VARIABLES: readonly string[] = [
  "level",
  "style",
  "language",
  "preserveTerms",
  "customInstructions",
  "input",
];

export const PROMPT_TEMPLATE_CATALOG: readonly PromptTemplateDescriptor[] = [
  {
    id: "summary",
    labelVi: "Tóm tắt tài liệu",
    labelEn: "Document Summary",
    descVi: "Mẫu system prompt khi sinh bản tóm tắt theo chương hoặc toàn tài liệu.",
    descEn: "System prompt template for chapter and full-document summaries.",
    structuredOutput: false,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Hãy tóm tắt nội dung một cách rõ ràng, có cấu trúc cho người học trình độ {{level}} theo phong cách {{style}}. Ngôn ngữ trả lời: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Summarize the material clearly with structured headings for a {{level}} learner using a {{style}} style. Respond in {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  {
    id: "flashcards",
    labelVi: "Tạo Flashcards",
    labelEn: "Flashcard Generator",
    descVi: "Điều chỉnh cách đặt câu hỏi, mặt sau và ví dụ cho thẻ FSRS.",
    descEn: "Customize question phrasing, concise answers, and hints for FSRS cards.",
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Tạo bộ thẻ ghi nhớ nguyên tử (atomic flashcards) phù hợp trình độ {{level}}, phong cách {{style}}, ưu tiên Active Recall. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Generate atomic active-recall flashcards tailored for a {{level}} learner with a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  {
    id: "quiz",
    labelVi: "Tạo Quiz & Đề thi",
    labelEn: "Quiz & Exam Generator",
    descVi: "Tùy chỉnh cách xây dựng phương án nhiễu và lời giải thích đáp án.",
    descEn: "Tune distractor quality and answer explanation depth.",
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Thiết kế câu hỏi kiểm tra hiểu sâu bản chất ở trình độ {{level}}, phong cách {{style}}, kèm giải thích rõ lý do đúng/sai. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Design concept-checking quiz questions at a {{level}} level with a {{style}} style and clear rationale for each option. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  {
    id: "mindmap",
    labelVi: "Sơ đồ tư duy (Mindmap)",
    labelEn: "Mindmap Generator",
    descVi: "Quy định độ sâu nhánh, ngắn gọn nhãn nút và quan hệ khái niệm.",
    descEn: "Control node conciseness, branch hierarchy, and concept relations.",
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Tổ chức kiến thức thành sơ đồ tư duy phân cấp rõ ràng, nhãn nút súc tích cho trình độ {{level}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Organize key concepts into a clear hierarchical mindmap with crisp node labels for a {{level}} learner. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  {
    id: "studioAudio",
    labelVi: "Course Studio & Audio Overview",
    labelEn: "Course Studio & Audio Overview",
    descVi: "Tùy biến giọng điệu hội thoại podcast và nhịp dẫn dắt kiến thức.",
    descEn: "Customize podcast dialogue tone, pacing, and teaching analogies.",
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Viết kịch bản Audio Overview tự nhiên, dễ nghe, giàu ví dụ thực tế cho người học trình độ {{level}}, phong cách {{style}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Write an engaging, conversational Audio Overview script with relatable analogies for a {{level}} learner in a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  {
    id: "studyCoach",
    labelVi: "Study Coach / Socratic",
    labelEn: "Study Coach / Socratic",
    descVi: "Điều chỉnh phong cách gợi mở, phản biện Feynman và động viên người học.",
    descEn: "Tune Socratic questioning, Feynman feedback, and coaching tone.",
    structuredOutput: false,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Đóng vai gia sư Socratic kiên nhẫn cho trình độ {{level}}, phong cách {{style}}. Không đưa ngay đáp án mà gợi mở từng bước. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Act as a patient Socratic tutor for a {{level}} learner using a {{style}} style. Guide with targeted questions before revealing the full answer. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  {
    id: "noteAi",
    labelVi: "Trợ lý Ghi chú (Note AI)",
    labelEn: "Note AI Assistant",
    descVi: "Tinh chỉnh cách biên tập, chuẩn hóa Markdown và nối wiki-link ghi chú.",
    descEn: "Customize note editing, Markdown formatting, and synthesis style.",
    structuredOutput: false,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions", "input"],
    defaultTemplateVi:
      "Biên tập ghi chú mạch lạc, giữ đúng ý gốc, trình độ {{level}}, phong cách {{style}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}\n\n{{input}}",
    defaultTemplateEn:
      "Refine the note cleanly while preserving original meaning for a {{level}} learner with a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}\n\n{{input}}",
  },
];

export type PromptTemplateOverridesMap = Partial<Record<PromptTemplateTaskId, string>>;

const VALID_PROMPT_IDS = new Set<string>(PROMPT_TEMPLATE_CATALOG.map((p) => p.id));

export function parsePromptTemplateOverrides(
  raw: string | undefined
): PromptTemplateOverridesMap {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: PromptTemplateOverridesMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!VALID_PROMPT_IDS.has(key) || typeof val !== "string") continue;
      const trimmed = val.trim();
      if (trimmed) {
        out[key as PromptTemplateTaskId] = trimmed.slice(0, 6000);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function renderPromptTemplate(
  template: string,
  variables: Partial<Record<string, string>>
): string {
  return template
    .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
      return variables[key] ?? "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function getDefaultPromptTemplate(
  taskId: PromptTemplateTaskId,
  locale: "vi" | "en"
): string {
  const found = PROMPT_TEMPLATE_CATALOG.find((p) => p.id === taskId);
  if (!found) return "";
  return locale === "vi" ? found.defaultTemplateVi : found.defaultTemplateEn;
}
