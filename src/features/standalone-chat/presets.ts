import type { ChatCustomSlashCommand } from "@/features/settings";
import type { StandaloneRuntimeOptions } from "./types";
export {
  type BuiltInAssistantPreset,
  resolveBuiltInAssistant,
  listBuiltInAssistants,
} from "./assistant-presets";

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
    labelVi: "Tạo hoặc sửa Artifact",
    labelEn: "Create or edit an artifact",
    descVi: "Soạn tài liệu, slide, bảng tính, biểu đồ, thiết kế hoặc ứng dụng tương tác trong Studio",
    descEn: "Build editable documents, slides, sheets, charts, designs or interactive apps in Studio",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? "Hãy tạo hoặc cập nhật Artifact chỉnh sửa được trong Studio. Chọn định dạng phù hợp nhất cho yêu cầu sau. " + (arg || "Minh họa tương tác cho chủ đề hiện tại")
        : "Create or update an editable Studio artifact. Choose the best format for this request. " + (arg || "Interactive illustration of the current topic"),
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
    skillSlug: "grill-me",
    isSkill: true,
    labelVi: "Phỏng vấn làm rõ (Grill Me)",
    labelEn: "Grill Me Interview",
    descVi: "AI hỏi từng câu một bằng thẻ trắc nghiệm kèm gợi ý Recommended trước khi làm",
    descEn: "Interactive 1-by-1 multiple-choice interview with recommended options before executing",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy dùng công cụ ask_user_question để phỏng vấn tôi từng câu một (kèm phương án đề xuất recommendedIndex: 0) nhằm chốt chặt mọi yêu cầu và nhánh thiết kế trước khi làm cho: ${arg || "ý tưởng này"}`
        : `Use ask_user_question to interview me one focused question at a time (with recommendedIndex: 0) to resolve every requirement and design trade-off before executing: ${arg || "this idea"}`,
  },
  {
    id: "tldr",
    command: "/tldr",
    category: "content",
    labelVi: "Tóm tắt siêu nhanh (TL;DR 30s)",
    labelEn: "30-second TL;DR Summary",
    descVi: "3–5 gạch đầu dòng cốt lõi đọc trong 30 giây kèm 1 kết luận hành động",
    descEn: "3–5 ultra-crisp bullets readable in 30 seconds plus 1 actionable takeaway",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tóm tắt siêu nhanh kiểu TL;DR (đọc trong 30 giây) gồm 3–5 gạch đầu dòng cốt lõi nhất và chốt 1 kết luận hành động cho:\n${arg || "nội dung hiện tại"}`
        : `Give an ultra-concise 30-second TL;DR with 3–5 core bullets plus 1 concrete actionable takeaway for:\n${arg || "the current content"}`,
  },
  {
    id: "verify",
    command: "/verify",
    category: "workflow",
    labelVi: "Kiểm chứng nhận định (Fact-Check)",
    labelEn: "Fact-Check & Verify Claims",
    descVi: "Đối chiếu tài liệu & Web để phân loại từng nhận định: Đúng / Sai / Thiếu bằng chứng",
    descEn: "Cross-check claims against documents & web into a True / False / Insufficient Evidence table",
    runtimePatch: { webSearch: true, workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy đối chiếu tài liệu trong workspace và tìm kiếm trên web để kiểm chứng từng nhận định sau, trình bày bảng Markdown gồm Nhận định | Kết luận (Đúng / Sai / Thiếu bằng chứng) | Giải thích | Nguồn:\n${arg || "..."}`
        : `Cross-check workspace documents and web search to fact-check each claim below in a Markdown table (Claim | Verdict: True / False / Insufficient Evidence | Rationale | Source):\n${arg || "..."}`,
  },
  {
    id: "review-mistakes",
    command: "/review-mistakes",
    category: "workflow",
    labelVi: "Ôn lại lỗi sai & lỗ hổng học tập",
    labelEn: "Review Learning Mistakes & Gaps",
    descVi: "Tổng hợp thẻ FSRS hay quên, câu Quiz sai, highlight Chưa hiểu & Feynman điểm thấp",
    descEn: "Aggregate FSRS leech cards, missed quiz items, Confusion highlights & low-score Feynman checks",
    runtimePatch: { workspaceTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi get_learning_mistakes_summary để tổng hợp thẻ FSRS hay quên (leech), câu Quiz sai gần nhất, highlight Chưa hiểu và bài Feynman điểm thấp${arg ? ` về: ${arg}` : ""}. Gom lỗi theo chủ đề, giải thích nguyên nhân gốc và đề xuất bài luyện lại hoặc thẻ sửa hiểu nhầm.`
        : `Call get_learning_mistakes_summary to aggregate FSRS leech cards, recent missed quiz questions, Confusion highlights, and low-score Feynman checks${arg ? ` on: ${arg}` : ""}. Group mistakes by theme, explain root causes, and propose targeted drills or remedial flashcards.`,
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
        ? `Hãy nạp skill deep-researcher (nếu có), dùng delegate_subagents để chia 2–4 Sub-agent chạy song song (tìm kiếm web, đọc nhiều nguồn, tra cứu thư viện) rồi lập báo cáo nghiên cứu sâu có trích dẫn rõ ràng về: ${arg || "..."}`
        : `Load the deep-researcher skill if available, use delegate_subagents to fan out 2–4 parallel sub-agents (web search, multi-URL reading, library lookup) and produce a well-cited deep research report on: ${arg || "..."}`,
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
