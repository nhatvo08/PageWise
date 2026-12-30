import type { LandingCopy } from "./landing-types";

export const LANDING_VI_PART1: Pick<
  LandingCopy,
  "nav" | "hero" | "appMap" | "pillars"
> = {
  nav: {
    brandSub: "Local-First · 5 Pillars",
    openWorkspace: "Mở Workspace",
    themeLabel: "Giao diện",
    langToggleAria: "VI — Chuyển sang tiếng Anh",
    chapters: [
      { id: "overview", label: "Tổng quan" },
      { id: "map", label: "Bản đồ" },
      { id: "pillars", label: "5 Trụ cột" },
      { id: "handbook", label: "Sổ tay" },
      { id: "commands", label: "Lệnh" },
      { id: "quickstart", label: "Cài đặt" },
      { id: "faq", label: "FAQ" },
    ],
  },
  hero: {
    badge: "Local-First · 5 Trụ cột Bền vững 20 Năm · Hybrid RAG · FSRS · Sandbox",
    titleStart: "Biến mọi trang sách thành ",
    titleEmphasis: "tri thức sống",
    titleEnd: " — sở hữu trọn đời cùng gia\u00A0sư\u00A0AI",
    subtitle:
      "PageWise hợp nhất đọc sâu đa định dạng, phiên học chủ động Fading Scaffold, bản đồ năng lực 5 trụ cột, Artifact Studio chuẩn Office, Code Sandbox và chuẩn xuất mở pwkb-v1 — chạy 100% riêng tư trên máy tính của bạn.",
    primaryCta: "Vào không gian học tập",
    secondaryCta: "Đọc sổ tay hướng dẫn",
    formatsLabel: "Định dạng & chuẩn mở:",
    trustPoints: [
      "100% lưu cục bộ SQLite + gói mở pwkb-v1",
      "Dùng mượt không cần tài khoản · hỗ trợ chế độ 0-AI",
      "Khóa local_only chặn cứng Cloud AI · tương thích Ollama",
    ],
    previewTabs: [
      { id: "studio", label: "Đọc sâu & Gia sư AI", badge: "Split-Pane" },
      { id: "study", label: "Phiên học & FSRS", badge: "/study" },
      { id: "mastery", label: "Năng lực 5 Trụ cột", badge: "/mastery" },
      { id: "artifacts", label: "Artifact Studio", badge: "Office" },
      { id: "sandbox", label: "Code Sandbox", badge: "Py / JS / SQL" },
      { id: "notes", label: "Ghi chú & Canvas", badge: "FTS5 · .drawio" },
    ],
  },
  appMap: {
    eyebrow: "Bản đồ dự án & Làm quen trong 5 phút",
    title: "Toàn bộ hệ sinh thái PageWise qua 2 chế độ & 13 màn hình",
    subtitle:
      "PageWise tách gọn hai nhịp làm việc ngay trên thanh điều hướng: Chế độ Học tập (Study) tĩnh tại để ôn luyện mỗi ngày và Chế độ Workspace đầy đủ cho sáng tạo, nghiên cứu và lập trình.",
    modesTitle: "Hai chế độ điều hướng linh hoạt",
    studyModeTitle: "Chế độ Study (Học tập tập trung)",
    studyModeDesc:
      "Giảm tối đa xao nhãng, đưa 5 khu vực cốt lõi lên thanh chính: kế hoạch hôm nay, phiên học chủ động, bản đồ năng lực, môn học và thư viện.",
    studyModeRoutes: ["/", "/study", "/mastery", "/courses", "/library"],
    workspaceModeTitle: "Chế độ Workspace (Sáng tạo & Toàn năng)",
    workspaceModeDesc:
      "Mở rộng thêm Kho ghi chú Canvas, quản lý bộ Thẻ nhớ FSRS, AI Chat tích hợp Artifact Studio + Code Sandbox và Cài đặt hệ thống.",
    workspaceModeRoutes: ["/notes", "/flashcards", "/chat", "/reader/[id]", "/settings"],
    filterLabels: {
      all: "Tất cả khu vực",
      study: "Học tập cốt lõi",
      create: "Sáng tạo & AI",
      system: "Chủ quyền & Hệ thống",
    },
    routes: [
      {
        route: "/",
        title: "Tổng quan & Kế hoạch hôm nay",
        category: "study",
        modeBadge: "Study",
        summary:
          "Ghép tự động lộ trình 5–30 phút/ngày từ thẻ đến hạn, lỗ hổng kiến thức, chương đang đọc dở và Chỉ số Tự chủ Tư duy.",
        highlights: ["Heatmap 12 tuần", "Đếm ngược kỳ thi", "Tỷ lệ nhớ 7 ngày"],
        ctaLabel: "Mở Tổng quan",
      },
      {
        route: "/study",
        title: "Phiên học Hợp nhất (Fading Scaffold)",
        category: "study",
        modeBadge: "Study",
        summary:
          "Phiên ôn tập tập trung giảm dần gợi ý từ L4 → L1, chấm mức độ tự tin trước khi mở đáp án để đo hiệu chuẩn κ chính xác.",
        highlights: ["Giàn giáo L4 → L1", "Chấm tự tin κ", "Sổ cái bằng chứng"],
        ctaLabel: "Bắt đầu Phiên học",
      },
      {
        route: "/mastery",
        title: "Trung tâm Năng lực & 5 Trụ cột",
        category: "study",
        modeBadge: "5 Tabs",
        summary:
          "5 tab chuyên sâu: Bản đồ Khái niệm, Mô hình Người học Dài hạn, Bộ nhớ Trí tuệ Cá nhân, Tư duy Độc lập và Bloom 5–7 Lab.",
        highlights: ["Graph-Bayesian P(know)", "Epistemic Partner", "N-of-1 Lab"],
        ctaLabel: "Mở Năng lực",
      },
      {
        route: "/library",
        title: "Thư viện Đa định dạng & Video",
        category: "study",
        modeBadge: "Ingest",
        summary:
          "Nạp PDF (+OCR), EPUB, PPTX, DOCX, Markdown, trang web chạy JavaScript (headless) và bài giảng YouTube có mốc thời gian.",
        highlights: ["7+ định dạng gốc", "Web JS Render", "YouTube Study Mode"],
        ctaLabel: "Mở Thư viện",
      },
      {
        route: "/reader/[id]",
        title: "Trình đọc sâu & Study Studio",
        category: "study",
        modeBadge: "Split-Pane",
        summary:
          "Đọc tài liệu song song gia sư AI 4 chế độ kèm thẻ trích dẫn [[unit:N]], ghi chú cạnh trang, Feynman check và Mindmap.",
        highlights: ["4 chế độ gia sư", "Đối chiếu đa sách", "PPTX Original/Text"],
        ctaLabel: "Vào Thư viện chọn sách",
      },
      {
        route: "/courses",
        title: "Môn học & Cross-Doc RAG",
        category: "study",
        modeBadge: "Multi-Source",
        summary:
          "Gom nhiều giáo trình, slide và video vào một môn học để hỏi đáp xuyên nguồn, so sánh mâu thuẫn, làm đề thi và Deep Research.",
        highlights: ["/compare & /contradictions", "Branch cuộc thoại", "Action Card duyệt"],
        ctaLabel: "Mở Môn học",
      },
      {
        route: "/chat",
        title: "AI Chat, Artifact Studio & Sandbox",
        category: "create",
        modeBadge: "Studio + IDE",
        summary:
          "Soạn & chỉnh sửa trực tiếp DOCX/XLSX/PPTX chuẩn Ribbon, chạy mã Python/JS/SQL trong Sandbox và cài Playbook / MCP Servers.",
        highlights: ["Office QA + Diff", "Pyodide & Local Python", "Extension Studio"],
        ctaLabel: "Mở AI Chat",
      },
      {
        route: "/notes",
        title: "Kho ghi chú & Bảng trắng Canvas",
        category: "create",
        modeBadge: "Vault + Graph",
        summary:
          "Viết Markdown + KaTeX + Mermaid, liên kết [[wikilink#^block-id]], lọc FTS5 nâng cao và biến kết quả thành sơ đồ .drawio.",
        highlights: ["Liên kết tới từng đoạn", "Nhúng ![[Note#^id]]", "Xuất/nhập .drawio"],
        ctaLabel: "Mở Kho ghi chú",
      },
      {
        route: "/flashcards",
        title: "Thẻ nhớ FSRS & Ôn tập",
        category: "create",
        modeBadge: "ts-fsrs",
        summary:
          "Quản lý thẻ Q&A, điền khuyết Cloze và che ảnh Image Occlusion; lên lịch tối ưu với ts-fsrs và hỗ trợ xuất sang Anki (.apkg).",
        highlights: ["Q&A · Cloze · Occlusion", "Xuất Anki .apkg", "PWA ôn trên điện thoại"],
        ctaLabel: "Mở Thẻ nhớ",
      },
      {
        route: "/settings",
        title: "Cài đặt AI, Chủ quyền & Chẩn đoán",
        category: "system",
        modeBadge: "Sovereignty",
        summary:
          "Cấu hình đa nhà cung cấp AI (đám mây & Ollama), xuất gói mở pwkb-v1 SHA-256, bật khóa local_only, Cascade Purge và Web Clipper.",
        highlights: ["Gói mở pwkb-v1", "Khóa local_only", "Mã hóa data/.secret"],
        ctaLabel: "Mở Cài đặt",
      },
    ],
    firstRunTitle: "Làm quen trọn vẹn trong 5 phút đầu tiên",
    firstRunSubtitle:
      "Bạn không cần cấu hình phức tạp hay API Key để bắt đầu — hãy đi theo đúng 5 bước dưới đây ngay sau khi mở ứng dụng.",
    firstRunSteps: [
      {
        step: "01",
        title: "Chọn giao diện đọc & ngôn ngữ",
        desc: "Chuyển giữa Sáng / Tối / Sepia (dịu mắt) và Tiếng Việt / EN; bấm Ctrl+K ở bất kỳ đâu để nhảy nhanh tới mọi màn hình.",
      },
      {
        step: "02",
        title: "Kết nối AI hoặc dùng chế độ 0-AI",
        desc: "Vào /settings thêm Gemini, OpenAI, Anthropic hoặc 1 chạm cấu hình Ollama/LM Studio ngoại tuyến — hoặc bỏ qua nếu chỉ đọc & ghi chú.",
      },
      {
        step: "03",
        title: "Nạp tài liệu đầu tiên vào Thư viện",
        desc: "Kéo thả PDF, EPUB, DOCX, PPTX, dán URL bài viết web hoặc link video YouTube vào /library để lập chỉ mục FTS5 + Vector.",
      },
      {
        step: "04",
        title: "Đọc sâu, tách khái niệm & ghi chú",
        desc: "Bôi đen đoạn khó để hỏi gia sư AI kèm trích dẫn [[unit:N]], lưu ghi chú liên kết và tạo khung khái niệm từ mục lục (0 token).",
      },
      {
        step: "05",
        title: "Duy trì phiên học 5–30 phút/ngày",
        desc: "Vào / hoặc /study để ôn thẻ FSRS giảm dần gợi ý, kiểm tra lỗ hổng trên /mastery và xuất gói mở pwkb-v1 định kỳ.",
      },
    ],
  },
  pillars: {
    eyebrow: "Kiến trúc Bền vững 20 Năm",
    title: "5 Trụ cột biến PageWise thành hạ tầng tri thức cả đời",
    subtitle:
      "Không chỉ là công cụ đọc sách nhất thời — PageWise được xây dựng xoay quanh 5 trụ cột khoa học nhận thức và chủ quyền dữ liệu đã hoàn thiện đầy đủ trong mã nguồn.",
    quote:
      "“Dùng AI để phát triển tư duy độc lập của con người — và bảo đảm ngay cả khi ứng dụng ngừng tồn tại sau 20 năm, toàn bộ tri thức của bạn vẫn mở đọc nguyên vẹn.”",
    items: [
      {
        number: "01",
        code: "PERSONAL MEMORY",
        title: "Bộ nhớ Trí tuệ Cá nhân",
        tagline: "Lưu giữ quan điểm, bối cảnh tiếp thu và hành trình bạn thay đổi nhận thức qua nhiều năm",
        desc: "Vượt xa ghi chú rời rạc: ghi lại nhận định cá nhân (Knowledge Claims) kèm lập trường và độ tự tin. Mỗi khi bạn tinh chỉnh, sửa sai hay đảo ngược quan điểm, lịch sử trước/sau cùng lý do được lưu bất biến trong dòng thời gian.",
        routeHref: "/mastery",
        routeLabel: "Mở Bộ nhớ Cá nhân",
        capabilities: [
          "Quan điểm cá nhân (Tin / Giả thuyết / Nghi vấn / Bác bỏ)",
          "Dòng thời gian đổi nhận thức & lịch sử tự sửa sai (append-only)",
          "Bối cảnh tiếp thu: mục tiêu dự án & câu hỏi dẫn dắt lúc đọc",
          "Đồ thị tri thức hợp nhất: supports · contradicts · refines · supersedes",
        ],
        highlightMetric: "Lịch sử tư duy bất biến",
      },
      {
        number: "02",
        code: "BLOOM 5–7 & LAB",
        title: "Hiểu biết Thực sự & Phòng Lab Thực nghiệm",
        tagline: "Phủ trọn 7 bậc thang Bloom và đo lường phương pháp học nào thực sự hiệu quả với chính bạn",
        desc: "Không dừng ở ghi nhớ mặt chữ: luyện 3 bậc tư duy cao nhất (Phân tích → Đánh giá → Sáng tạo) kèm tự chấm Rubric siêu nhận thức. Tự chạy thử nghiệm N-of-1 trong 14–30 ngày để xem Feynman, Flashcard hay Quiz mang lại mức nhớ trễ 7 ngày cao nhất.",
        routeHref: "/mastery",
        routeLabel: "Mở Bloom 5–7 Lab",
        capabilities: [
          "Thang năng lực 7 bậc: Tiếp cận → Hiểu → Nhớ → Vận dụng → Phân tích → Đánh giá → Sáng tạo",
          "Tự chấm Rubric trước khi AI phản biện & lưu thành Quan điểm cá nhân",
          "Bảng Method Attribution thống kê Lift theo từng phương pháp học",
          "Thử nghiệm tự kiểm chứng N-of-1 Self-Experiments với dữ liệu thật",
        ],
        highlightMetric: "7 bậc Bloom · N-of-1",
      },
      {
        number: "03",
        code: "LEARNER MODEL",
        title: "Mô hình Người học Dài hạn Pluggable",
        tagline: "Phân biệt rạch ròi giữa “đã đọc xong”, “đúng nhờ gợi ý” và “thật sự làm chủ”",
        desc: "Kiến trúc mở learnerModelRegistry cùng Graph-Bayesian Engine v2 ước lượng xác suất hiểu thực sự P(know), phát hiện ảo giác thông thạo (rất tự tin nhưng sai), truy vết lỗ hổng tiên quyết đang gây nghẽn và liên kết khái niệm xuyên nhiều môn học.",
        routeHref: "/mastery",
        routeLabel: "Mở Chẩn đoán Người học",
        capabilities: [
          "Ước lượng P(know) + hiệu chuẩn κ theo bằng chứng không gợi ý",
          "Truy nguyên lỗ hổng tiên quyết (Root-Cause Prerequisite Gap)",
          "Liên kết khái niệm chuẩn xuyên năm học (Canonical Concepts)",
          "Phân loại lỗi tư duy lặp lại & Benchmark Offline Replay (AUC/Brier/ECE)",
        ],
        highlightMetric: "Graph-Bayesian v2",
      },
      {
        number: "04",
        code: "EPISTEMIC PARTNER",
        title: "Đối tác Tư duy Độc lập (Cognitive Augmentation)",
        tagline: "Phác thảo lập luận của bạn trước (Think-First) để chống lệ thuộc AI",
        desc: "Thay vì trả lời thay, PageWise mời bạn viết phác thảo trước rồi mới phản biện theo 5 chế độ: bóc tách Dữ kiện / Suy luận / Suy đoán / Giới hạn, vạch giả định ngầm, dựng góc nhìn đối lập (Steelman) và quét mâu thuẫn với Bộ nhớ Cá nhân.",
        routeHref: "/mastery",
        routeLabel: "Mở Tư duy Độc lập",
        capabilities: [
          "5 chế độ: /critique · /assumptions · /steelman · /contradictions · Tự giải thích",
          "Gắn nhãn nhận thức rõ ràng: [Fact] · [Inference] · [Speculation] · [Limit]",
          "Đối chiếu mâu thuẫn tự động với quan điểm cũ & ghi revision 1 chạm",
          "Chỉ số Tự chủ Tư duy (14 ngày) theo dõi tỷ lệ Think-First vs AI Offload",
        ],
        highlightMetric: "Think-First · 0-AI fallback",
      },
      {
        number: "05",
        code: "SOVEREIGNTY 20Y",
        title: "Quyền sở hữu Tri thức Chuẩn mở 20 Năm",
        tagline: "Provenance minh bạch, gói mở pwkb-v1 đọc không cần app, khóa local_only & xóa sạch triệt để",
        desc: "Mọi mẩu tri thức đều ghi rõ nguồn gốc (Dữ liệu gốc / Người dùng viết / AI suy diễn / AI đã xác minh). Xuất toàn bộ kho tri thức ra thư mục chuẩn mở pwkb-v1 (Markdown+YAML, JSON-LD, JSONL, tệp gốc & SCHEMA.md) có kiểm tra toàn vẹn SHA-256.",
        routeHref: "/settings",
        routeLabel: "Mở Quản trị Chủ quyền",
        capabilities: [
          "Xuất/nhập gói mở pwkb-v1 ra thư mục cục bộ (không bị giới hạn 64MB)",
          "Xác minh toàn vẹn SHA-256 bằng UI hoặc CLI scripts/verify-pwkb.mjs",
          "Khóa Local-Only chặn cứng Cloud AI ở tầng runtime (chỉ cho phép Ollama cục bộ)",
          "Cascade Purge xóa sạch SQLite, FTS5, vector, nhật ký AI, tệp đĩa & VACUUM",
        ],
        highlightMetric: "pwkb-v1 · SHA-256",
      },
    ],
  },
};
