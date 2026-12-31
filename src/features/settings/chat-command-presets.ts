export interface StarterRuleTemplate {
  id: string;
  titleVi: string;
  titleEn: string;
  contentVi: string;
  contentEn: string;
}

export interface BuiltInSlashCommandMeta {
  readonly id: string;
  readonly command: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
}

export const BUILTIN_SLASH_COMMAND_META: readonly BuiltInSlashCommandMeta[] = [
  {
    id: "web",
    command: "/web",
    labelVi: "Tìm kiếm Web mới nhất",
    labelEn: "Live Web Search",
    descVi: "Bật Native Web Search để tra cứu thông tin thời gian thực",
    descEn: "Enable native Web Search for up-to-date information",
  },
  {
    id: "artifact",
    command: "/artifact",
    labelVi: "Tạo hoặc sửa Artifact",
    labelEn: "Create or edit an artifact",
    descVi: "Soạn tài liệu, slide, bảng tính, biểu đồ, thiết kế hoặc ứng dụng tương tác trong Studio",
    descEn: "Build editable documents, slides, sheets, charts, designs or interactive apps in Studio",
  },
  {
    id: "diagram",
    command: "/diagram",
    labelVi: "Vẽ sơ đồ Mermaid",
    labelEn: "Draw Mermaid Diagram",
    descVi: "Vẽ sơ đồ luồng, kiến trúc hoặc mindmap và mở ở khung Canvas",
    descEn: "Generate a Mermaid flowchart, sequence, or architecture diagram",
  },
  {
    id: "code",
    command: "/code",
    labelVi: "Viết / Tối ưu Code",
    labelEn: "Write or Optimize Code",
    descVi: "Viết giải pháp code sạch kèm phân tích độ phức tạp và edge cases",
    descEn: "Write clean, production-grade code with edge cases and complexity notes",
  },
  {
    id: "summarize",
    command: "/summarize",
    labelVi: "Tóm tắt có cấu trúc",
    labelEn: "Structured Summary",
    descVi: "Rút gọn ý chính, điểm hành động và bảng tóm lược",
    descEn: "Distill key points, action items, and a concise overview",
  },
  {
    id: "translate",
    command: "/translate",
    labelVi: "Dịch tự nhiên",
    labelEn: "Natural Translation",
    descVi: "Dịch mượt mà theo ngữ cảnh, giữ nguyên thuật ngữ chuyên môn",
    descEn: "Context-aware natural translation preserving technical terms",
  },
  {
    id: "compare",
    command: "/compare",
    labelVi: "Bảng so sánh chi tiết",
    labelEn: "Comparison Matrix",
    descVi: "So sánh đa tiêu chí bằng bảng Markdown trực quan",
    descEn: "Compare options across key criteria in a Markdown table",
  },
  {
    id: "library",
    command: "/library",
    labelVi: "Tra cứu thư viện & ghi chú PageWise",
    labelEn: "Search PageWise Library & Notes",
    descVi: "Bật Workspace Tools để AI tự tìm trong sách, ghi chú và khóa học của bạn",
    descEn: "Enable Workspace Tools to search your PageWise documents, notes, and courses",
  },
  {
    id: "note",
    command: "/note",
    labelVi: "Đề xuất lưu Ghi chú vào Vault",
    labelEn: "Draft Note for Vault",
    descVi: "Tổng hợp thành thẻ duyệt lưu 1 chạm vào Notes Vault",
    descEn: "Summarize into a 1-click approval card to save into Notes Vault",
  },
  {
    id: "plan",
    command: "/plan",
    labelVi: "Lập kế hoạch từng bước",
    labelEn: "Step-by-Step Plan",
    descVi: "Phân rã mục tiêu thành checklist từng bước trước khi thực hiện",
    descEn: "Break down a complex goal into a structured step-by-step plan",
  },
  {
    id: "grill-me",
    command: "/grill-me",
    labelVi: "Phỏng vấn làm rõ (Grill Me)",
    labelEn: "Grill Me Interview",
    descVi: "AI hỏi từng câu một bằng thẻ trắc nghiệm kèm gợi ý Recommended trước khi làm",
    descEn: "Interactive 1-by-1 multiple-choice interview with recommended options before executing",
  },
  {
    id: "tldr",
    command: "/tldr",
    labelVi: "Tóm tắt siêu nhanh (TL;DR 30s)",
    labelEn: "30-second TL;DR Summary",
    descVi: "3–5 gạch đầu dòng cốt lõi đọc trong 30 giây kèm 1 kết luận hành động",
    descEn: "3–5 ultra-crisp bullets readable in 30 seconds plus 1 actionable takeaway",
  },
  {
    id: "verify",
    command: "/verify",
    labelVi: "Kiểm chứng nhận định (Fact-Check)",
    labelEn: "Fact-Check & Verify Claims",
    descVi: "Đối chiếu tài liệu & Web để phân loại từng nhận định: Đúng / Sai / Thiếu bằng chứng",
    descEn: "Cross-check claims against documents & web into a True / False / Insufficient Evidence table",
  },
  {
    id: "review-mistakes",
    command: "/review-mistakes",
    labelVi: "Ôn lại lỗi sai & lỗ hổng học tập",
    labelEn: "Review Learning Mistakes & Gaps",
    descVi: "Tổng hợp thẻ FSRS hay quên, câu Quiz sai, highlight Chưa hiểu & Feynman điểm thấp",
    descEn: "Aggregate FSRS leech cards, missed quiz items, Confusion highlights & low-score Feynman checks",
  },
  {
    id: "research",
    command: "/research",
    labelVi: "Nghiên cứu sâu đa nguồn",
    labelEn: "Deep Multi-Source Research",
    descVi: "Bật Web Search + đọc nhiều URL song song và lập báo cáo có dẫn chứng",
    descEn: "Enable Web Search + parallel URL reading to produce a cited brief",
  },
  {
    id: "analyze",
    command: "/analyze",
    labelVi: "Phân tích File / Thư mục / Bảng tính",
    labelEn: "Analyze Workspace Files & Data",
    descVi: "Duyệt cây tệp, đọc bảng tính/code và chạy JS Sandbox phân tích dữ liệu",
    descEn: "Inspect uploaded folders, code, or spreadsheets with Workspace tools & JS Sandbox",
  },
  {
    id: "export",
    command: "/export",
    labelVi: "Tạo & Xuất tệp tải về (DOCX/XLSX/ZIP)",
    labelEn: "Export Downloadable File",
    descVi: "Xuất trực tiếp kết quả thành tệp DOCX, XLSX, CSV, HTML, MD hoặc ZIP",
    descEn: "Generate and export a downloadable DOCX, XLSX, CSV, HTML, MD, or ZIP file",
  },
  {
    id: "compact",
    command: "/compact",
    labelVi: "Nén & Tóm tắt mạch hội thoại",
    labelEn: "Compact Conversation Context",
    descVi: "Tóm tắt toàn bộ quyết định và ngữ cảnh quan trọng để tiếp tục gọn nhẹ",
    descEn: "Distill conversation decisions and key context into a compact checkpoint",
  },
  {
    id: "memory",
    command: "/memory",
    labelVi: "Lưu / Tra cứu Bộ nhớ dài hạn",
    labelEn: "Save or Search Memory",
    descVi: "Lưu thông tin/sở thích mới vào Memory hoặc liệt kê những gì AI đã nhớ",
    descEn: "Save a new long-term preference to Memory or search saved facts",
  },
  {
    id: "skill",
    command: "/skill",
    labelVi: "Kích hoạt Skill chuyên môn",
    labelEn: "Activate Specialist Skill",
    descVi: "Nạp nhanh một Skill (VD: /skill codebase-reviewer) để AI tuân theo quy trình chuẩn",
    descEn: "Load a specialist Skill (e.g. /skill codebase-reviewer) for structured execution",
  },
  {
    id: "new",
    command: "/new",
    labelVi: "Phiên trò chuyện mới",
    labelEn: "Start New Chat",
    descVi: "Mở ngay một phiên chat mới sạch sẽ",
    descEn: "Start a fresh conversation immediately",
  },
];

export const STARTER_CHAT_RULES: readonly StarterRuleTemplate[] = [
  {
    id: "concise-direct",
    titleVi: "Đi thẳng trọng tâm, ngắn gọn",
    titleEn: "Concise & direct answers",
    contentVi:
      "Trả lời thẳng vào vấn đề, tránh rào đón dư thừa. Ưu tiên gạch đầu dòng ngắn gọn và tóm tắt kết luận ở đầu.",
    contentEn:
      "Answer directly without filler or preamble. Prefer crisp bullet points and lead with the key takeaway.",
  },
  {
    id: "code-edge-cases",
    titleVi: "Code sạch kèm edge cases",
    titleEn: "Clean code with edge cases",
    contentVi:
      "Khi viết code, luôn đảm bảo chuẩn type-safe, xử lý lỗi rõ ràng và liệt kê ngắn gọn các trường hợp biên (edge cases) cần lưu ý.",
    contentEn:
      "When writing code, prioritize type safety, clear error handling, and briefly call out important edge cases.",
  },
  {
    id: "feynman-intuition",
    titleVi: "Giải thích trực quan kiểu Feynman",
    titleEn: "Feynman intuitive explanations",
    contentVi:
      "Luôn giải thích bản chất bằng ví dụ đời thường hoặc phép ẩn dụ trực quan trước khi trình bày định nghĩa hay công thức hàn lâm.",
    contentEn:
      "Always build intuition with a concrete analogy or everyday example before introducing formal definitions or equations.",
  },
  {
    id: "keep-english-terms",
    titleVi: "Giữ nguyên thuật ngữ chuyên ngành tiếng Anh",
    titleEn: "Preserve technical English terms",
    contentVi:
      "Khi giải thích bằng tiếng Việt, giữ nguyên các thuật ngữ kỹ thuật/chuyên ngành tiếng Anh quan trọng kèm chú thích ngắn nếu cần.",
    contentEn:
      "When explaining in Vietnamese, preserve key English technical terminology with brief inline glosses where helpful.",
  },
];
