import { matchRegisteredSlashCommand, slashCommandRegistry } from "@/core";
import type { ChatRuntimeOptions } from "./types";

export interface SlashCommandDef {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  isSkill?: boolean;
  skillSlug?: string;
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
  {
    id: "research",
    command: "/research",
    labelVi: "Nghiên cứu sâu song song (Multi-Agent)",
    labelEn: "Deep Parallel Research (Multi-Agent)",
    descVi: "Chia nhánh 2–4 Sub-agent tra cứu đồng thời tài liệu, thư viện & web rồi tổng hợp có trích dẫn",
    descEn: "Fan out 2–4 read-only sub-agents across documents, library, and web for cited synthesis",
    runtimePatch: { agenticTools: true, webSearch: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tiến hành nghiên cứu sâu đa góc nhìn về: ${arg || "chủ đề hiện tại"}. Sử dụng delegate_subagents để chia 2–4 Sub-agent chạy song song (VD: phân tích tài liệu gốc, đối chiếu nguồn khác trong thư viện, kiểm chứng nguồn web mới nhất) rồi tổng hợp báo cáo có cấu trúc kèm trích dẫn rõ ràng.`
        : `Conduct deep multi-angle research on: ${arg || "the current topic"}. Use delegate_subagents to fan out 2–4 parallel sub-agents (e.g. primary document analysis, library cross-reference, latest web verification) and synthesize a structured, cited report.`,
  },
  {
    id: "plan",
    command: "/plan",
    labelVi: "Lập kế hoạch từng bước",
    labelEn: "Step-by-Step Plan",
    descVi: "Phân rã mục tiêu học/làm việc thành checklist từng bước",
    descEn: "Break down the goal into a structured step-by-step checklist",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi update_task_plan và lập kế hoạch từng bước rõ ràng cho: ${arg || "nội dung đang học"}`
        : `Call update_task_plan and build a clear step-by-step plan for: ${arg || "the current study topic"}`,
  },
  {
    id: "grill-me",
    command: "/grill-me",
    labelVi: "Phỏng vấn làm rõ (Grill Me)",
    labelEn: "Grill Me Interview",
    descVi: "AI hỏi từng câu một bằng thẻ trắc nghiệm kèm gợi ý Recommended trước khi làm",
    descEn: "Interactive 1-by-1 multiple-choice interview with recommended options before executing",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi công cụ ask_user_question để phỏng vấn tôi từng câu một (mỗi lượt 1 câu kèm phương án đề xuất recommendedIndex: 0) nhằm làm rõ mọi nhánh quyết định trước khi làm: ${arg || "chủ đề đang mở"}`
        : `Call ask_user_question to interview me one focused question at a time (with recommendedIndex: 0) to resolve every branch before executing: ${arg || "the current topic"}`,
  },
  {
    id: "analyze",
    command: "/analyze",
    labelVi: "Phân tích tệp Workspace",
    labelEn: "Analyze Workspace Files",
    descVi: "Duyệt & phân tích các tệp/thư mục/bảng tính đã tải lên trong Workspace",
    descEn: "Inspect and analyze uploaded Workspace files, folders, or spreadsheets",
    runtimePatch: { agenticTools: true, codeExecution: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy dùng công cụ Workspace Files và run_workspace_js để phân tích các tệp đã tải lên${arg ? ` — tập trung vào: ${arg}` : ""}.`
        : `Use Workspace File tools and run_workspace_js to analyze the uploaded files${arg ? ` — focusing on: ${arg}` : ""}.`,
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
    id: "export",
    command: "/export",
    labelVi: "Xuất tệp tải về (DOCX/XLSX/ZIP)",
    labelEn: "Export Downloadable File",
    descVi: "Tạo tệp DOCX, XLSX, CSV, HTML hoặc Markdown tải về 1 chạm",
    descEn: "Generate a 1-click downloadable DOCX, XLSX, CSV, HTML, or Markdown file",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi create_artifact_file để xuất tệp kết quả tải về cho: ${arg || "nội dung vừa trao đổi"}`
        : `Call create_artifact_file to export a downloadable file for: ${arg || "our discussion"}`,
  },
  {
    id: "skill",
    command: "/skill",
    labelVi: "Kích hoạt Skill chuyên môn",
    labelEn: "Activate Specialist Skill",
    descVi: "Nạp nhanh một Skill (VD: /skill study-designer) cho phiên hiện tại",
    descEn: "Load a specialist Skill (e.g. /skill study-designer) for this turn",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) => {
      const [slug, ...rest] = arg.trim().split(/\s+/);
      const task = rest.join(" ");
      if (!slug) {
        return locale === "vi"
          ? "Hãy liệt kê các Skills đang bật và gợi ý Skill phù hợp nhất."
          : "List the enabled Skills and recommend the best one for my task.";
      }
      return locale === "vi"
        ? `Hãy gọi load_skill({ slug: "${slug}" }) và áp dụng quy trình của Skill đó cho: ${task || "trang/tài liệu hiện tại"}`
        : `Call load_skill({ slug: "${slug}" }) and follow its workflow for: ${task || "the current document"}`;
    },
  },
  {
    id: "confusions",
    command: "/confusions",
    labelVi: "Giải đáp toàn bộ đoạn Chưa hiểu",
    labelEn: "Explain all Confusions",
    descVi: "Đọc các highlight màu Hồng (Chưa hiểu) và giải thích cặn kẽ theo trình tự logic",
    descEn: "Read all pink Confusion highlights in this document and explain them step by step",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi công cụ get_semantic_highlights({ role: "confusion" }) để lấy toàn bộ các đoạn tôi đánh dấu Chưa hiểu (màu Hồng) trong tài liệu này, sau đó giải thích từng đoạn theo thứ tự logic từ nền tảng đến nâng cao kèm ví dụ minh họa.${arg ? ` Lưu ý thêm: ${arg}` : ""}`
        : `Call get_semantic_highlights({ role: "confusion" }) to fetch all passages I marked as Confusion (pink) in this document, then explain each one in logical order with intuitive examples.${arg ? ` Extra focus: ${arg}` : ""}`,
  },
  {
    id: "exam-focus",
    command: "/exam-focus",
    labelVi: "Ôn thi từ Trọng tâm & Thẻ hay quên",
    labelEn: "Exam Focus & Leech Drill",
    descVi: "Tổng hợp highlight Trọng tâm thi (màu Tím) + thẻ Leech và đặt câu hỏi bẫy ôn thi",
    descEn: "Synthesize purple Exam Focus highlights + leech cards and drill high-yield trap questions",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi get_semantic_highlights({ role: "exam_focus" }) và get_study_signals() để tổng hợp trọng tâm ôn thi từ các mục màu Tím và thẻ hay quên của tôi, sau đó đặt 3 câu hỏi bẫy dễ nhầm kèm giải thích.${arg ? ` Tập trung vào: ${arg}` : ""}`
        : `Call get_semantic_highlights({ role: "exam_focus" }) and get_study_signals() to synthesize my purple Exam Focus highlights and leech cards, then quiz me with 3 tricky exam-style questions.${arg ? ` Focus on: ${arg}` : ""}`,
  },
  {
    id: "deepen",
    command: "/deepen",
    labelVi: "Phản biện & đào sâu ghi chú tự học",
    labelEn: "Critique & Deepen Self-Study Notes",
    descVi: "Đọc ghi chú/khái niệm tự tổng hợp ở mục hiện tại, chỉ ra lỗ hổng và mở rộng liên hệ",
    descEn: "Inspect my notes and concept graph at the current section to challenge gaps and deepen insight",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale, unit) =>
      locale === "vi"
        ? `Hãy gọi get_concept_graph({ unitIndex: ${unit} }) và search_user_notes để đọc những gì tôi vừa tự ghi chú/tổng hợp tại mục ${unit}. Hãy phản biện nhẹ nhàng, chỉ ra lỗ hổng hoặc điểm dễ nhầm, và mở rộng liên hệ sâu hơn.${arg ? ` Chủ đề: ${arg}` : ""}`
        : `Call get_concept_graph({ unitIndex: ${unit} }) and search_user_notes to review what I compiled at unit ${unit}. Gently critique gaps or blind spots, deepen the causal links, and ask one transfer question.${arg ? ` Focus: ${arg}` : ""}`,
  },
  {
    id: "goal",
    command: "/goal",
    labelVi: "Chế độ Mục tiêu & Tự kiểm chứng (/goal)",
    labelEn: "Goal & Verification Loop (/goal)",
    descVi: "Thực thi mục tiêu phức tạp kèm lập kế hoạch, kiểm chứng tiêu chí và ngân sách giới hạn",
    descEn: "Execute a multi-step goal with structured plan, verifier check, and bounded budget",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `[CHẾ ĐỘ MỤC TIÊU /goal]: Hãy lập kế hoạch rõ ràng bằng update_task_plan, thực thi từng bước và tự gọi sub-agent verifier kiểm chứng kỹ kết quả trước khi kết luận cho mục tiêu sau: ${arg || "(nêu rõ mục tiêu cần hoàn thành)"}`
        : `[GOAL MODE /goal]: Create an explicit step checklist with update_task_plan, execute systematically, and invoke a verifier sub-agent to audit acceptance criteria before concluding for: ${arg || "(specify the goal)"}`,
  },
  {
    id: "explain-diagram",
    command: "/explain-diagram",
    labelVi: "Giải thích sơ đồ, hình vẽ & công thức",
    labelEn: "Explain diagram, figure & formula",
    descVi: "Phân tích từng thành phần hình vẽ, biểu đồ hoặc công thức trên trang hiện tại và ý nghĩa thực tiễn",
    descEn: "Break down every component of diagrams, charts, or formulas on the current page with practical intuition",
    overrideScope: "unit",
    capturePageIfPossible: true,
    buildPrompt: (arg, locale, unit) =>
      locale === "vi"
        ? `Hãy phân tích kỹ từng thành phần của sơ đồ, biểu đồ, hình vẽ hoặc công thức chính trên trang ${unit} hiện tại${arg ? ` (tập trung vào: ${arg})` : ""}: (1) Tổng quan mục đích của hình/công thức, (2) Giải thích từng thành phần/trục/ký hiệu/luồng dữ liệu, (3) Ý nghĩa thực tiễn và điểm dễ hiểu nhầm khi đọc.`
        : `Break down every component of the key diagram, chart, figure, or formula on current page ${unit}${arg ? ` (focusing on: ${arg})` : ""}: (1) Overall purpose, (2) Component-by-component / axis / symbol / flow walkthrough, (3) Practical meaning and common misreadings.`,
  },
  {
    id: "tldr",
    command: "/tldr",
    labelVi: "Tóm tắt siêu nhanh (TL;DR 30s)",
    labelEn: "30-second TL;DR summary",
    descVi: "3–5 gạch đầu dòng cốt lõi đọc trong 30 giây kèm 1 kết luận hành động",
    descEn: "3–5 ultra-crisp core bullets readable in 30 seconds plus 1 actionable takeaway",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tóm tắt siêu nhanh kiểu TL;DR (đọc trong 30 giây) gồm đúng 3–5 gạch đầu dòng cốt lõi nhất và chốt lại bằng 1 kết luận/hành động cụ thể${arg ? ` cho: ${arg}` : " cho nội dung hiện tại"}. Không dài dòng.`
        : `Give an ultra-concise 30-second TL;DR with 3–5 high-signal core bullets followed by 1 concrete takeaway/action${arg ? ` for: ${arg}` : " for the current content"}. Zero fluff.`,
  },
  {
    id: "verify",
    command: "/verify",
    labelVi: "Kiểm chứng nhận định (Fact-Check)",
    labelEn: "Fact-check & verify claims",
    descVi: "Đối chiếu tài liệu & Web để phân loại từng nhận định: Đúng / Sai / Thiếu bằng chứng",
    descEn: "Cross-check claims against documents & web into a Verified / False / Insufficient Evidence table",
    runtimePatch: { webSearch: true, agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy đối chiếu tài liệu nguồn và tìm kiếm trên web để kiểm chứng từng nhận định trong: ${arg || "nội dung hiện tại"}. Bắt buộc trình bày bảng Markdown gồm các cột: Nhận định | Kết luận (Đúng / Sai / Thiếu bằng chứng) | Giải thích ngắn gọn | Nguồn dẫn chứng.`
        : `Cross-check against source documents and web search to fact-check every claim in: ${arg || "the current context"}. Present a Markdown table with columns: Claim | Verdict (True / False / Insufficient Evidence) | Brief Rationale | Cited Source.`,
  },
  {
    id: "review-mistakes",
    command: "/review-mistakes",
    labelVi: "Ôn lại lỗi sai & lỗ hổng học tập",
    labelEn: "Review learning mistakes & gaps",
    descVi: "Tổng hợp thẻ hay quên (Leech), câu Quiz sai, đoạn Chưa hiểu & Feynman thấp điểm",
    descEn: "Aggregate FSRS leech cards, missed quiz items, Confusion highlights & low-score Feynman checks",
    runtimePatch: { agenticTools: true },
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy gọi công cụ get_learning_mistakes_summary để tổng hợp toàn bộ thẻ FSRS hay quên (leech), câu Quiz sai gần nhất, highlight Chưa hiểu và bài Feynman điểm thấp${arg ? ` liên quan đến: ${arg}` : ""}. Sau đó gom lỗi theo chủ đề, phân tích nguyên nhân gốc dễ nhầm và đề xuất bài luyện lại hoặc thẻ sửa hiểu nhầm.`
        : `Call get_learning_mistakes_summary to aggregate FSRS leech/high-lapse cards, recent missed quiz questions, Confusion highlights, and low-score Feynman checks${arg ? ` related to: ${arg}` : ""}. Group recurring mistakes by theme, explain root misconceptions, and propose targeted drills or remedial flashcards.`,
  },
  {
    id: "compact",
    command: "/compact",
    labelVi: "Nén ngữ cảnh hội thoại (/compact)",
    labelEn: "Compact conversation context (/compact)",
    descVi: "Tóm tắt cấu trúc giữ lại mục tiêu, quyết định, file đã sửa và giải phóng token",
    descEn: "Fold older turns into a structured state summary preserving goals, decisions, and modified files",
    buildPrompt: (arg, locale) =>
      locale === "vi"
        ? `Hãy tóm tắt ngắn gọn trạng thái hiện tại của phiên làm việc gồm 4 mục (Mục tiêu · Quyết định đã chốt · File/Artifact đã sửa · Việc còn lại)${arg ? ` — ưu tiên giữ kỹ phần: ${arg}` : ""}.`
        : `Summarize the current session state into 4 crisp sections (Active Goal · Confirmed Decisions · Modified Files/Artifacts · Open Items)${arg ? ` — prioritizing: ${arg}` : ""}.`,
  },
];

// Register built-in slash commands into the core plugin socket (idempotent for HMR/tests).
for (const cmd of SLASH_COMMANDS) {
  if (!slashCommandRegistry.has(cmd.id)) {
    slashCommandRegistry.register({
      id: cmd.id,
      command: cmd.command,
      surfaces: cmd.id === "explain-diagram" ? ["reader"] : ["reader", "standalone"],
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

export function matchSlashCommand(rawInput: string, plugins: readonly SlashCommandDef[] = []): {
  cmd: SlashCommandDef;
  arg: string;
} | null {
  const hit = matchRegisteredSlashCommand(rawInput, "reader");
  if (!hit) {
    const [token, ...args] = rawInput.trim().split(" ");
    const cmd = plugins.find((entry) => entry.command === token.toLowerCase());
    return cmd ? { cmd, arg: args.join(" ").trim() } : null;
  }
  const builtin = SLASH_COMMANDS.find((c) => c.id === hit.cmd.id);
  return { cmd: builtin ?? (hit.cmd as unknown as SlashCommandDef), arg: hit.arg };
}
