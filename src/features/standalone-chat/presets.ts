import type { ChatCustomSlashCommand } from "@/features/settings";
import type {
  ChatAssistantItem,
  StandaloneRuntimeOptions,
} from "./types";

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

export const BUILTIN_ASSISTANTS: readonly BuiltInAssistantPreset[] = [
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

export interface StandaloneSlashCommand {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  category?: "workflow" | "file" | "content" | "system" | "skill" | "custom";
  skillSlug?: string;
  isSkill?: boolean;
  isCustomized?: boolean;
  runtimePatch?: Partial<StandaloneRuntimeOptions>;
  buildPrompt: (arg: string, locale: "vi" | "en") => string;
}

export const STANDALONE_SLASH_COMMANDS: readonly StandaloneSlashCommand[] = [
  {
    id: "web",
    command: "/web",
    labelVi: "Tìm kiếm Web mới nhất",
    labelEn: "Live Web Search",
    descVi: "Bật Native Web Search để tra cứu thông tin thời gian thực",
    descEn: "Enable native Web Search for up-to-date information",
    runtimePatch: { webSearch: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tìm kiếm trên web để trả lời chính xác kèm nguồn dẫn chứng cho: ${arg || "..."}`
        : `Search the web and provide an up-to-date, cited answer for: ${arg || "..."}`,
  },
  {
    id: "artifact",
    command: "/artifact",
    labelVi: "Tạo Artifact tương tác (HTML/SVG)",
    labelEn: "Build Interactive Artifact",
    descVi: "Tạo ứng dụng nhỏ, dashboard hoặc minh họa HTML/SVG chạy trực tiếp ở khung phải",
    descEn: "Generate a self-contained interactive HTML/SVG artifact in the right pane",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tạo một Artifact tương tác hoàn chỉnh gói trong một khối \`\`\`html duy nhất (gồm CSS + JS inline, giao diện đẹp, hiện đại) cho: ${arg || "minh họa tương tác"}`
        : `Create a complete, self-contained interactive artifact inside a single \`\`\`html code block (with clean inline CSS + JS) for: ${arg || "an interactive demo"}`,
  },
  {
    id: "diagram",
    command: "/diagram",
    labelVi: "Vẽ sơ đồ Mermaid",
    labelEn: "Draw Mermaid Diagram",
    descVi: "Vẽ sơ đồ luồng, kiến trúc hoặc mindmap và mở ở khung Canvas",
    descEn: "Generate a Mermaid flowchart, sequence, or architecture diagram",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy vẽ sơ đồ Mermaid trực quan và rõ ràng cho: ${arg || "chủ đề này"}, kèm giải thích ngắn gọn.`
        : `Draw a clean, well-structured Mermaid diagram for: ${arg || "this topic"}, with a concise explanation.`,
  },
  {
    id: "code",
    command: "/code",
    labelVi: "Viết / Tối ưu Code",
    labelEn: "Write or Optimize Code",
    descVi: "Viết giải pháp code sạch kèm phân tích độ phức tạp và edge cases",
    descEn: "Write clean, production-grade code with edge cases and complexity notes",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy viết code sạch, đầy đủ kiểu dữ liệu và giải thích ngắn gọn edge cases cho: ${arg || "..."}`
        : `Write clean, type-safe code and briefly cover edge cases for: ${arg || "..."}`,
  },
  {
    id: "summarize",
    command: "/summarize",
    labelVi: "Tóm tắt có cấu trúc",
    labelEn: "Structured Summary",
    descVi: "Rút gọn ý chính, điểm hành động và bảng tóm lược",
    descEn: "Distill key points, action items, and a concise overview",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tóm tắt có cấu trúc (ý cốt lõi, điểm nổi bật, hành động đề xuất) cho nội dung sau:\n${arg}`
        : `Provide a structured summary (core takeaways, highlights, next steps) for:\n${arg}`,
  },
  {
    id: "translate",
    command: "/translate",
    labelVi: "Dịch tự nhiên",
    labelEn: "Natural Translation",
    descVi: "Dịch mượt mà theo ngữ cảnh, giữ nguyên thuật ngữ chuyên môn",
    descEn: "Context-aware natural translation preserving technical terms",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy dịch nội dung sau thật tự nhiên, chuẩn ngữ cảnh và giữ nguyên thuật ngữ quan trọng:\n${arg}`
        : `Translate the following naturally while preserving technical terminology and tone:\n${arg}`,
  },
  {
    id: "compare",
    command: "/compare",
    labelVi: "Bảng so sánh chi tiết",
    labelEn: "Comparison Matrix",
    descVi: "So sánh đa tiêu chí bằng bảng Markdown trực quan",
    descEn: "Compare options across key criteria in a Markdown table",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy lập bảng so sánh chi tiết (tiêu chí, ưu/nhược điểm, khi nào nên chọn) cho: ${arg || "..."}`
        : `Create a detailed comparison table (criteria, pros/cons, best use cases) for: ${arg || "..."}`,
  },
  {
    id: "library",
    command: "/library",
    labelVi: "Tra cứu thư viện & ghi chú PageWise",
    labelEn: "Search PageWise Library & Notes",
    descVi: "Bật Workspace Tools để AI tự tìm trong sách, ghi chú và khóa học của bạn",
    descEn: "Enable Workspace Tools to search your PageWise documents, notes, and courses",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy dùng công cụ tra cứu thư viện tài liệu và ghi chú PageWise của tôi để tìm và tổng hợp thông tin về: ${arg || "..."}`
        : `Use the PageWise library and notes tools to search and synthesize everything I have on: ${arg || "..."}`,
  },
  {
    id: "note",
    command: "/note",
    labelVi: "Đề xuất lưu Ghi chú vào Vault",
    labelEn: "Draft Note for Vault",
    descVi: "Tổng hợp thành thẻ duyệt lưu 1 chạm vào Notes Vault",
    descEn: "Summarize into a 1-click approval card to save into Notes Vault",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tổng hợp nội dung ${arg ? `về "${arg}"` : "cuộc trò chuyện này"} thành một ghi chú Markdown mạch lạc và gọi công cụ propose_create_note để tôi lưu 1 chạm vào Notes Vault.`
        : `Synthesize ${arg ? `"${arg}"` : "this conversation"} into a clean Markdown note and call propose_create_note so I can save it to my Notes Vault in 1 click.`,
  },
  {
    id: "plan",
    command: "/plan",
    category: "workflow",
    labelVi: "Lập kế hoạch từng bước",
    labelEn: "Step-by-Step Plan",
    descVi: "Phân rã mục tiêu thành checklist từng bước trước khi thực hiện",
    descEn: "Break down a complex goal into a structured step-by-step plan",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy lập kế hoạch chi tiết từng bước (gọi update_task_plan để hiển thị checklist, nêu rõ rủi ro, phụ thuộc và thứ tự ưu tiên) trước khi triển khai cho: ${arg || "yêu cầu hiện tại"}`
        : `Create a structured step-by-step plan (call update_task_plan for a live checklist, noting dependencies, risks, and execution order) before executing: ${arg || "the current request"}`,
  },
  {
    id: "grill-me",
    command: "/grill-me",
    category: "workflow",
    labelVi: "Phỏng vấn làm rõ yêu cầu",
    labelEn: "Interview & Clarify",
    descVi: "AI hỏi ngược từng câu một kèm gợi ý để chốt chặt thiết kế trước khi làm",
    descEn: "Have AI interview you one question at a time to clarify requirements",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy phỏng vấn tôi từng câu một (mỗi lượt chỉ hỏi 1 câu quan trọng nhất kèm phương án bạn đề xuất) để làm rõ toàn bộ yêu cầu và quyết định thiết kế trước khi bắt tay làm cho: ${arg || "ý tưởng này"}`
        : `Interview me one question at a time (provide your recommended option for each question) to clarify all requirements and design trade-offs before building: ${arg || "this idea"}`,
  },
  {
    id: "research",
    command: "/research",
    category: "workflow",
    labelVi: "Nghiên cứu sâu đa nguồn",
    labelEn: "Deep Multi-Source Research",
    descVi: "Bật Web Search + đọc nhiều URL song song và lập báo cáo có dẫn chứng",
    descEn: "Enable Web Search + parallel URL reading to produce a cited brief",
    skillSlug: "deep-researcher",
    runtimePatch: { webSearch: true, urlContext: true, workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy nạp skill deep-researcher (nếu có), dùng tìm kiếm web và đọc song song nhiều nguồn để lập báo cáo nghiên cứu sâu có trích dẫn rõ ràng về: ${arg || "..."}`
        : `Load the deep-researcher skill if available, use web search and parallel URL fetching to produce a well-cited deep research report on: ${arg || "..."}`,
  },
  {
    id: "analyze",
    command: "/analyze",
    category: "file",
    labelVi: "Phân tích File / Thư mục / Bảng tính",
    labelEn: "Analyze Workspace Files & Data",
    descVi: "Duyệt cây tệp, đọc bảng tính/code và chạy JS Sandbox phân tích dữ liệu",
    descEn: "Inspect uploaded folders, code, or spreadsheets with Workspace tools & JS Sandbox",
    runtimePatch: { workspaceTools: true, codeExecution: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy dùng list_workspace_files, read_workspace_file, inspect_spreadsheet và run_workspace_js để phân tích kỹ các tệp/thư mục đã tải lên trong Workspace${arg ? ` — tập trung vào: ${arg}` : ""}.`
        : `Use list_workspace_files, read_workspace_file, inspect_spreadsheet, and run_workspace_js to thoroughly analyze the uploaded Workspace files/folders${arg ? ` — focusing on: ${arg}` : ""}.`,
  },
  {
    id: "export",
    command: "/export",
    category: "file",
    labelVi: "Tạo & Xuất tệp tải về (DOCX/XLSX/ZIP)",
    labelEn: "Export Downloadable File",
    descVi: "Xuất trực tiếp kết quả thành tệp DOCX, XLSX, CSV, HTML, MD hoặc ZIP",
    descEn: "Generate and export a downloadable DOCX, XLSX, CSV, HTML, MD, or ZIP file",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tổng hợp nội dung và gọi công cụ create_artifact_file để tạo tệp kết quả tải về trực tiếp cho: ${arg || "nội dung cuộc trò chuyện này (mặc định DOCX hoặc Markdown)"}`
        : `Synthesize the content and call create_artifact_file to generate a downloadable file for: ${arg || "this conversation (default DOCX or Markdown)"}`,
  },
  {
    id: "compact",
    command: "/compact",
    category: "system",
    labelVi: "Nén & Tóm tắt mạch hội thoại",
    labelEn: "Compact Conversation Context",
    descVi: "Tóm tắt toàn bộ quyết định và ngữ cảnh quan trọng để tiếp tục gọn nhẹ",
    descEn: "Distill conversation decisions and key context into a compact checkpoint",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy nén toàn bộ cuộc trò chuyện này thành một bản checkpoint ngắn gọn, súc tích gồm: (1) Mục tiêu chính, (2) Các quyết định/dữ kiện đã chốt, (3) Tệp/tài nguyên liên quan, (4) Việc cần làm tiếp theo.${arg ? ` Lưu ý thêm: ${arg}` : ""}`
        : `Compact this conversation into a concise checkpoint covering: (1) Core goal, (2) Decisions & verified facts, (3) Relevant files/resources, (4) Next steps.${arg ? ` Additional focus: ${arg}` : ""}`,
  },
  {
    id: "memory",
    command: "/memory",
    category: "system",
    labelVi: "Lưu / Tra cứu Bộ nhớ dài hạn",
    labelEn: "Save or Search Memory",
    descVi: "Lưu thông tin/sở thích mới vào Memory hoặc liệt kê những gì AI đã nhớ",
    descEn: "Save a new long-term preference to Memory or search saved facts",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      arg.trim()
        ? locale === "vi"
          ? `Hãy gọi remember_user_fact để lưu thông tin sau vào bộ nhớ dài hạn của tôi: ${arg}`
          : `Call remember_user_fact to save this to my long-term memory: ${arg}`
        : locale === "vi"
          ? "Hãy gọi search_user_memory để liệt kê toàn bộ những thông tin bạn đang ghi nhớ về tôi."
          : "Call search_user_memory to list everything currently saved in my long-term memory.",
  },
  {
    id: "skill",
    command: "/skill",
    category: "system",
    labelVi: "Kích hoạt Skill chuyên môn",
    labelEn: "Activate Specialist Skill",
    descVi: "Nạp nhanh một Skill (VD: /skill codebase-reviewer) để AI tuân theo quy trình chuẩn",
    descEn: "Load a specialist Skill (e.g. /skill codebase-reviewer) for structured execution",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) => {
      const [slug, ...rest] = arg.trim().split(/\s+/);
      const task = rest.join(" ");
      if (!slug) {
        return locale === "vi"
          ? "Hãy liệt kê các Skills đang bật và gợi ý Skill phù hợp nhất cho nhu cầu hiện tại của tôi."
          : "List the currently enabled Skills and suggest the best one for my task.";
      }
      return locale === "vi"
        ? `Hãy gọi load_skill({ slug: "${slug}" }) và tuân thủ nghiêm ngặt quy trình của Skill đó để thực hiện: ${task || "yêu cầu tiếp theo của tôi"}`
        : `Call load_skill({ slug: "${slug}" }) and follow its instructions closely for: ${task || "my current request"}`;
    },
  },
  {
    id: "new",
    command: "/new",
    category: "system",
    labelVi: "Phiên trò chuyện mới",
    labelEn: "Start New Chat",
    descVi: "Mở ngay một phiên chat mới sạch sẽ",
    descEn: "Start a fresh conversation immediately",
    buildPrompt: (_arg, locale) =>
      locale === "vi" ? "Bắt đầu phiên trò chuyện mới." : "Start a new conversation.",
  },
];

export interface SkillSlashSource {
  id: string;
  slug: string;
  name: string;
  description: string;
  enabled: boolean;
  toolPresets?: Partial<StandaloneRuntimeOptions>;
}

export function resolveEffectiveSlashCommands(
  customCommands: ChatCustomSlashCommand[] = [],
  disabledIds: string[] = [],
  skills: SkillSlashSource[] = [],
  pluginCommands: StandaloneSlashCommand[] = []
): StandaloneSlashCommand[] {
  const disabledSet = new Set(disabledIds);
  const overridesByBuiltInId = new Map<string, ChatCustomSlashCommand>();
  const pureCustoms: ChatCustomSlashCommand[] = [];

  for (const c of customCommands) {
    if (c.overridesBuiltInId) {
      overridesByBuiltInId.set(c.overridesBuiltInId, c);
    } else {
      pureCustoms.push(c);
    }
  }

  const toResolvedCustom = (
    c: ChatCustomSlashCommand,
    isCustomized = false
  ): StandaloneSlashCommand => ({
    id: c.overridesBuiltInId || c.id,
    command: c.command.startsWith("/")
      ? c.command.toLowerCase()
      : `/${c.command.toLowerCase()}`,
    labelVi: c.label || c.command,
    labelEn: c.label || c.command,
    descVi: c.description || c.promptTemplate.slice(0, 80),
    descEn: c.description || c.promptTemplate.slice(0, 80),
    category: c.category ?? (isCustomized ? "workflow" : "custom"),
    skillSlug: c.skillSlug,
    isCustomized,
    runtimePatch: c.runtimePatch,
    buildPrompt: (arg) => {
      const base = c.promptTemplate.includes("{{input}}")
        ? c.promptTemplate.replace(/\{\{input\}\}/g, arg || "")
        : arg
          ? `${c.promptTemplate}\n\n${arg}`
          : c.promptTemplate;
      if (c.skillSlug) {
        return `[Skill: /${c.skillSlug}] ${base}`;
      }
      return base;
    },
  });

  const builtIns = STANDALONE_SLASH_COMMANDS.filter(
    (c) => !disabledSet.has(c.id)
  ).map((b) => {
    const override = overridesByBuiltInId.get(b.id);
    return override ? toResolvedCustom(override, true) : b;
  });

  const customResolved = pureCustoms.map((c) => toResolvedCustom(c, false));

  const usedTriggers = new Set([
    ...customResolved.map((c) => c.command),
    ...builtIns.map((c) => c.command),
  ]);

  const skillCommands: StandaloneSlashCommand[] = skills
    .filter((s) => s.enabled && !usedTriggers.has(`/${s.slug.toLowerCase()}`))
    .map((s) => ({
      id: `skill:${s.slug}`,
      command: `/${s.slug.toLowerCase()}`,
      labelVi: s.name,
      labelEn: s.name,
      descVi: s.description || `Skill: ${s.name}`,
      descEn: s.description || `Skill: ${s.name}`,
      category: "skill",
      skillSlug: s.slug,
      isSkill: true,
      runtimePatch: { workspaceTools: true, ...(s.toolPresets ?? {}) },
      buildPrompt: (arg, locale) =>
        locale === "vi"
          ? `Hãy kích hoạt và làm theo Skill \`${s.slug}\` (${s.name}) (gọi \`load_skill({ slug: "${s.slug}" })\` nếu chưa nạp) cho yêu cầu: ${arg || "..."}`
          : `Activate and follow Skill \`${s.slug}\` (${s.name}) (call \`load_skill({ slug: "${s.slug}" })\` if not yet loaded) for: ${arg || "..."}`,
    }));

  const existing = [...customResolved, ...builtIns, ...skillCommands];
  const reserved = new Set(existing.map((c) => c.command));
  return [...existing, ...pluginCommands.filter((c) => !reserved.has(c.command))];
}

export function matchStandaloneSlashCommand(
  rawInput: string,
  commands: readonly StandaloneSlashCommand[] = STANDALONE_SLASH_COMMANDS
): {
  cmd: StandaloneSlashCommand;
  arg: string;
} | null {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith("/")) return null;
  const firstSpace = trimmed.indexOf(" ");
  const token = (
    firstSpace >= 0 ? trimmed.slice(0, firstSpace) : trimmed
  ).toLowerCase();
  const arg = firstSpace >= 0 ? trimmed.slice(firstSpace + 1).trim() : "";
  const cmd = commands.find((c) => c.command === token);
  if (!cmd) return null;
  return { cmd, arg };
}
