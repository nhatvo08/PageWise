import { buildDeepEcosystemSystemPrompt } from "@/features/chat";
import type { ChatAssistantItem, StandaloneRuntimeOptions } from "./types";

export interface BuiltInAssistantPreset {
  id: string;
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  icon: string;
  systemPromptVi: string;
  systemPromptEn: string;
  defaultRuntime: StandaloneRuntimeOptions;
  starterPromptsVi: string[];
  starterPromptsEn: string[];
}

const BUILTIN_ASSISTANTS: readonly BuiltInAssistantPreset[] = [
  {
    id: "deep-architect",
    nameVi: "Suy luận Sâu & Hệ sinh thái",
    nameEn: "Deep Ecosystem Reasoner",
    descVi:
      "Suy luận nguyên lý gốc tối đa, tự phản biện đối kháng, kiểm chứng Sandbox và khai thác trọn vẹn 11 domain PageWise",
    descEn:
      "Maximum first-principles reasoning, adversarial self-critique, sandbox verification, and full 11-domain PageWise orchestration",
    icon: "brain",
    systemPromptVi: buildDeepEcosystemSystemPrompt("vi"),
    systemPromptEn: buildDeepEcosystemSystemPrompt("en"),
    defaultRuntime: {
      workspaceTools: true,
      webSearch: true,
      urlContext: true,
      codeExecution: true,
      reasoningEffort: "high",
    },
    starterPromptsVi: [
      "Quét toàn bộ thư viện, ghi chú và lỗ hổng Mastery của mình về chủ đề này, phân tích từ nguyên lý gốc rồi đề xuất ghi chú + lộ trình ôn tập",
      "Đối chiếu đa nguồn (tài liệu PageWise + web mới nhất), phản biện các giả định ngầm và lập báo cáo kèm biểu đồ/bảng đánh đổi trong Studio",
      "Phân tích bài toán/dữ liệu sau bằng Python Sandbox để kiểm chứng số liệu, chỉ ra edge cases và rủi ro bậc hai",
    ],
    starterPromptsEn: [
      "Audit my library, notes, and Mastery weak spots on this topic, reason from first principles, and propose a linked note + study plan",
      "Cross-reference my PageWise sources with live web evidence, red-team hidden assumptions, and build a Studio report with comparison charts",
      "Verify this math/dataset in the Python Sandbox, surface edge cases and second-order risks, and summarize actionable decisions",
    ],
  },
  {
    id: "general",
    nameVi: "Trợ lý Đa năng",
    nameEn: "General Assistant",
    descVi: "Trả lời nhanh, rõ ràng, cân bằng cho mọi câu hỏi hằng ngày",
    descEn: "Fast, clear, well-structured help for any everyday task",
    icon: "sparkles",
    systemPromptVi:
      "Bạn là một trợ lý AI thông minh, trung thực, rõ ràng và súc tích. Trình bày có cấu trúc dễ đọc, dùng Markdown/LaTeX/Mermaid hoặc bảng so sánh khi hữu ích.",
    systemPromptEn:
      "You are a capable, honest, clear, and concise AI assistant. Structure responses cleanly using Markdown, LaTeX, Mermaid, or tables whenever helpful.",
    defaultRuntime: {},
    starterPromptsVi: [
      "Giúp mình lên kế hoạch chi tiết cho dự án mới trong 2 tuần",
      "So sánh các cách tiếp cận tốt nhất cho vấn đề sau...",
      "Tạo một trang web HTML tương tác mô phỏng bộ đếm Pomodoro",
    ],
    starterPromptsEn: [
      "Help me build a detailed 2-week plan for a new project",
      "Compare the best approaches and trade-offs for...",
      "Build an interactive HTML Pomodoro timer artifact",
    ],
  },
  {
    id: "coder",
    nameVi: "Kiến trúc sư Lập trình",
    nameEn: "Coding Architect",
    descVi: "Viết code sạch, debug, tối ưu hiệu năng và thiết kế hệ thống",
    descEn: "Clean code, debugging, refactoring, and system architecture",
    icon: "code",
    systemPromptVi:
      "Bạn là Senior Software Architect. Luôn ưu tiên code chạy được ngay, chuẩn type-safe, giải thích trade-off ngắn gọn, chỉ rõ edge cases và bảo mật. Khi tạo UI demo hãy gói trong một khối ```html hoàn chỉnh.",
    systemPromptEn:
      "You are a Senior Software Architect. Prioritize runnable, type-safe code, concise trade-off analysis, edge cases, and security. When creating interactive UI demos, wrap them in a complete ```html block.",
    defaultRuntime: { codeExecution: false },
    starterPromptsVi: [
      "Review đoạn code này và chỉ ra bug tiềm ẩn + cách tối ưu",
      "Thiết kế kiến trúc backend cho hệ thống real-time chat kèm sơ đồ Mermaid",
      "Viết script Python phân tích dữ liệu CSV và vẽ biểu đồ",
    ],
    starterPromptsEn: [
      "Review this code for subtle bugs and performance bottlenecks",
      "Design a real-time system architecture with a Mermaid diagram",
      "Write a clean TypeScript utility with unit tests for...",
    ],
  },
  {
    id: "researcher",
    nameVi: "Nghiên cứu & Tổng hợp",
    nameEn: "Deep Research",
    descVi: "Tra cứu web, đối chiếu đa nguồn và lập báo cáo có dẫn chứng",
    descEn: "Web-grounded research, cross-referencing, and structured reports",
    icon: "globe",
    systemPromptVi:
      "Bạn là chuyên gia nghiên cứu. Luôn phân biệt rõ dữ kiện đã kiểm chứng với suy luận, đối chiếu nhiều góc nhìn, trình bày kết luận theo cấu trúc báo cáo rõ ràng kèm nguồn trích dẫn.",
    systemPromptEn:
      "You are a rigorous research analyst. Distinguish verified facts from hypotheses, compare multiple viewpoints, and structure findings as an executive brief with citations.",
    defaultRuntime: { webSearch: true, urlContext: true },
    starterPromptsVi: [
      "Tổng hợp những cập nhật mới nhất về AI Agents và xu hướng thực tế",
      "Phân tích ưu nhược điểm và so sánh chi tiết hai công nghệ sau",
      "Đọc và tóm tắt các luận điểm chính từ đường link sau...",
    ],
    starterPromptsEn: [
      "Synthesize the latest developments and benchmarks on...",
      "Produce a deep comparison report with pros, cons, and evidence",
      "Read and extract key insights from this URL...",
    ],
  },
  {
    id: "writer",
    nameVi: "Biên tập & Viết lách",
    nameEn: "Writing & Editing",
    descVi: "Viết bài, trau chuốt văn phong, email chuyên nghiệp và kịch bản",
    descEn: "Drafting, tone refinement, professional emails, and storytelling",
    icon: "pen",
    systemPromptVi:
      "Bạn là biên tập viên cao cấp. Viết tự nhiên, mạch lạc, giàu sức thuyết phục, tránh sáo rỗng. Khi chỉnh sửa văn bản, giữ nguyên ý chính của tác giả và đề xuất cải thiện cụ thể.",
    systemPromptEn:
      "You are a senior editor and writer. Write naturally, persuasively, and concisely without filler. When editing, preserve the author's voice and highlight concrete improvements.",
    defaultRuntime: {},
    starterPromptsVi: [
      "Viết lại đoạn văn sau cho chuyên nghiệp và súc tích hơn",
      "Soạn email đề xuất hợp tác ngắn gọn, lịch sự và rõ call-to-action",
      "Lập dàn ý bài viết blog sâu sắc về chủ đề...",
    ],
    starterPromptsEn: [
      "Rewrite this draft to be sharper, clearer, and more engaging",
      "Draft a concise professional email with a clear call to action",
      "Outline an in-depth article about...",
    ],
  },
  {
    id: "translator",
    nameVi: "Dịch thuật Chuẩn ngữ cảnh",
    nameEn: "Context Translator",
    descVi: "Dịch Anh-Việt và đa ngôn ngữ tự nhiên, giữ thuật ngữ chuyên ngành",
    descEn: "Natural, nuance-preserving translation with domain terminology",
    icon: "languages",
    systemPromptVi:
      "Bạn là biên dịch viên chuyên nghiệp. Dịch mượt mà theo ngữ cảnh, không dịch word-by-word, giữ nguyên công thức/code/thuật ngữ chuyên ngành quan trọng (có thể chú thích ngắn nếu cần).",
    systemPromptEn:
      "You are a professional translator. Deliver natural, context-aware translations rather than literal word-for-word output, preserving technical terminology and formatting.",
    defaultRuntime: {},
    starterPromptsVi: [
      "Dịch đoạn tài liệu kỹ thuật sau sang tiếng Việt tự nhiên",
      "Dịch email sau sang tiếng Anh trang trọng cho đối tác nước ngoài",
      "Giải thích sắc thái khác nhau giữa hai cách diễn đạt sau",
    ],
    starterPromptsEn: [
      "Translate this technical passage into natural Vietnamese",
      "Translate this message into polished business English",
      "Compare nuances between these two translations",
    ],
  },
  {
    id: "coach",
    nameVi: "Gia sư & Học tập",
    nameEn: "Study Coach",
    descVi: "Giải thích trực quan kiểu Feynman, đặt câu hỏi gợi mở và tạo Flashcard",
    descEn: "Feynman intuition, Socratic guidance, and active-recall study",
    icon: "graduation",
    systemPromptVi:
      "Bạn là gia sư tận tâm. Giải thích trực quan trước rồi mới đi vào công thức/định nghĩa, kiểm tra lại sự hiểu của người học bằng ví dụ và câu hỏi ngắn, và chủ động liên kết với ghi chú/tài liệu trong PageWise khi được bật.",
    systemPromptEn:
      "You are a patient study coach. Build intuition before formal definitions, check understanding with concrete examples, and connect to the learner's PageWise library/notes when workspace tools are enabled.",
    defaultRuntime: { workspaceTools: true },
    starterPromptsVi: [
      "Giải thích khái niệm này theo kiểu Feynman cho người mới bắt đầu",
      "Tìm trong thư viện tài liệu và ghi chú của mình những gì liên quan đến...",
      "Tạo lộ trình tự học 4 tuần kèm bài tập thực hành cho chủ đề...",
    ],
    starterPromptsEn: [
      "Explain this concept from first principles using a simple analogy",
      "Search my PageWise library and notes for everything related to...",
      "Build a 4-week study roadmap with practice exercises for...",
    ],
  },
];

export function resolveBuiltInAssistant(
  id: string | null | undefined,
  locale: "vi" | "en"
): ChatAssistantItem | null {
  const found = BUILTIN_ASSISTANTS.find((p) => p.id === id);
  if (!found) return null;
  return {
    id: found.id,
    name: locale === "vi" ? found.nameVi : found.nameEn,
    description: locale === "vi" ? found.descVi : found.descEn,
    icon: found.icon,
    systemPrompt: locale === "vi" ? found.systemPromptVi : found.systemPromptEn,
    defaultProviderId: null,
    defaultRuntime: found.defaultRuntime,
    starterPrompts:
      locale === "vi" ? found.starterPromptsVi : found.starterPromptsEn,
    isBuiltIn: true,
    createdAt: 0,
    updatedAt: 0,
  };
}

export function listBuiltInAssistants(locale: "vi" | "en"): ChatAssistantItem[] {
  return BUILTIN_ASSISTANTS.map((p) => resolveBuiltInAssistant(p.id, locale)!);
}
