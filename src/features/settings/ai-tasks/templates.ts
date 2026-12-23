import type { AiTaskPromptDescriptor } from "@/core";
export const templates: Record<string, AiTaskPromptDescriptor | undefined> = {
  summary: {
    structuredOutput: false,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Hãy tóm tắt nội dung một cách rõ ràng, có cấu trúc cho người học trình độ {{level}} theo phong cách {{style}}. Ngôn ngữ trả lời: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Summarize the material clearly with structured headings for a {{level}} learner using a {{style}} style. Respond in {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  flashcards: {
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Tạo bộ thẻ ghi nhớ nguyên tử (atomic flashcards) phù hợp trình độ {{level}}, phong cách {{style}}, ưu tiên Active Recall. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Generate atomic active-recall flashcards tailored for a {{level}} learner with a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  quiz: {
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Thiết kế câu hỏi kiểm tra hiểu sâu bản chất ở trình độ {{level}}, phong cách {{style}}, kèm giải thích rõ lý do đúng/sai. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Design concept-checking quiz questions at a {{level}} level with a {{style}} style and clear rationale for each option. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  mindmap: {
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Tổ chức kiến thức thành sơ đồ tư duy phân cấp rõ ràng, nhãn nút súc tích cho trình độ {{level}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Organize key concepts into a clear hierarchical mindmap with crisp node labels for a {{level}} learner. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  studioAudio: {
    structuredOutput: true,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Viết kịch bản Audio Overview tự nhiên, dễ nghe, giàu ví dụ thực tế cho người học trình độ {{level}}, phong cách {{style}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Write an engaging, conversational Audio Overview script with relatable analogies for a {{level}} learner in a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  studyCoach: {
    structuredOutput: false,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions"],
    defaultTemplateVi:
      "Đóng vai gia sư Socratic kiên nhẫn cho trình độ {{level}}, phong cách {{style}}. Không đưa ngay đáp án mà gợi mở từng bước. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
    defaultTemplateEn:
      "Act as a patient Socratic tutor for a {{level}} learner using a {{style}} style. Guide with targeted questions before revealing the full answer. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
  },
  noteAi: {
    structuredOutput: false,
    variables: ["level", "style", "language", "preserveTerms", "customInstructions", "input"],
    defaultTemplateVi:
      "Biên tập ghi chú mạch lạc, giữ đúng ý gốc, trình độ {{level}}, phong cách {{style}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}\n\n{{input}}",
    defaultTemplateEn:
      "Refine the note cleanly while preserving original meaning for a {{level}} learner with a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}\n\n{{input}}",
  },
};
