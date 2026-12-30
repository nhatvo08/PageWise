import type { LandingCopy } from "./landing-types";

export const LANDING_VI_PART3: Pick<
  LandingCopy,
  "quickstart" | "useCases" | "ctaFooter"
> = {
  quickstart: {
    eyebrow: "Kiến trúc Local-First & Vận hành",
    title: "Cài đặt 1 chạm, cập nhật an toàn & làm chủ toàn bộ hạ tầng",
    subtitle:
      "Không cần Docker phức tạp, không cần tạo tài khoản hay cài trước Node.js. Trình khởi chạy tự tải Node 24 LTS portable (kiểm tra SHA-256), đóng gói bản production và mở ngay localhost:3000.",
    stats: [
      { value: "13", label: "Màn hình App Router" },
      { value: "25", label: "Miền tính năng dọc" },
      { value: "14", label: "Plugin Sockets lõi" },
      { value: "62", label: "Bảng SQLite + Drizzle" },
      { value: "33", label: "Tác vụ AI cấu hình riêng" },
      { value: "5 Pillars", label: "Hệ thống Eval tự động" },
    ],
    providersTitle: "Tự do chọn mô hình AI — Đám mây hoặc 100% Ngoại tuyến",
    providersSubtitle:
      "Phân công model riêng cho Chat, Vision/YouTube và Embedding (VD: nomic-embed-text, bge-m3) với chuỗi dự phòng Fallback.",
    providers: [
      { name: "Google Gemini", role: "Chat · Vision · Video YouTube", badge: "Đa phương thức" },
      { name: "OpenAI", role: "Chat Completions & Responses API", badge: "Tốc độ cao" },
      { name: "Anthropic Claude", role: "Phân tích, phản biện & viết sâu", badge: "Tư duy dài" },
      { name: "Ollama / LM Studio", role: "1 chạm tối ưu Local AI ngoại tuyến", badge: "Miễn phí · Riêng tư" },
      { name: "OpenAI-Compatible", role: "vLLM · Gateway · Router tùy biến", badge: "Linh hoạt" },
    ],
    installTitle: "Cài đặt & khởi chạy trong chưa đầy 2 phút",
    installSubtitle:
      "Chọn hệ điều hành của bạn. Tự động đổi cổng trống (3000–3020) nếu cổng 3000 đang bận; từ lần thứ 2 khởi động gần như tức thì.",
    copied: "Đã chép",
    copy: "Sao chép",
    updateLabel: "Cập nhật phiên bản mới (giữ nguyên 100% dữ liệu)",
    updateCommand: "git pull origin main",
    updateWarning:
      "Trước khi cập nhật, nhấn Ctrl+C để tắt app và sao lưu thư mục data/ ra ngoài. Tuyệt đối không chạy git clean -fdx vì sẽ xóa thư mục data/!",
    extraToolsLabel: "Các lệnh tiện ích hữu dụng cho Power-User",
    extraTools: [
      {
        label: "Cài trình duyệt headless (đọc Web JS & phụ đề YouTube)",
        cmd: "npm run browser:install",
        note: "Chỉ cần chạy 1 lần duy nhất; Windows có thể dùng luôn Microsoft Edge sẵn có.",
      },
      {
        label: "Xác minh gói chủ quyền tri thức pwkb-v1 (SHA-256)",
        cmd: "node scripts/verify-pwkb.mjs <đường-dẫn-thư-mục-pwkb>",
        note: "Kiểm tra không thiếu tệp và khớp 100% mã băm SHA-256 độc lập ngoài ứng dụng.",
      },
      {
        label: "Ép build lại sạch sau cập nhật lớn",
        cmd: "npm start -- --rebuild",
        note: "Chạy kiểm tra môi trường bất cứ lúc nào bằng npm run doctor.",
      },
    ],
    tabs: [
      {
        id: "windows",
        label: "Windows",
        command: "git clone https://github.com/nhatvo08/PageWise.git\ncd PageWise\n.\\start.bat",
        note: "Hoặc tải ZIP từ GitHub rồi nhấp đúp start.bat — tự tải Node 24 LTS portable nếu máy chưa có và tự mở localhost:3000.",
      },
      {
        id: "macos",
        label: "macOS",
        command: "git clone https://github.com/nhatvo08/PageWise.git\ncd PageWise\n./start.sh",
        note: "Bạn cũng có thể nhấp đúp start.command trong Finder. Tự tối ưu bộ nhớ build theo RAM máy.",
      },
      {
        id: "linux",
        label: "Linux",
        command: "git clone https://github.com/nhatvo08/PageWise.git\ncd PageWise\nchmod +x start.sh && ./start.sh",
        note: "Nếu cài Playwright trên Linux thiếu thư viện hệ thống, chạy thêm: npx playwright-core install --with-deps chromium --only-shell.",
      },
      {
        id: "cli",
        label: "Node 24 CLI",
        command: "npm start -- --open",
        note: "Dành cho máy đã cài sẵn Node.js 24 LTS. Dùng --rebuild để build lại hoặc --host 0.0.0.0 cho mạng LAN (có Basic Auth).",
      },
    ],
    handbookCalloutTitle: "Muốn hiểu sâu từng dòng dữ liệu và kiến trúc của PageWise?",
    handbookCalloutDesc:
      "Dự án đi kèm cuốn sách docs/PAGEWISE.md (18 chương đời thường + lịch luyện 365 ngày + sổ tra cứu 180 API) — hãy nạp thẳng tệp này vào PageWise Reader để vừa đọc vừa thực hành!",
  },
  useCases: {
    eyebrow: "Ứng dụng Thực tế & Giải đáp",
    title: "Thiết kế cho người học nghiêm túc ở mọi nhịp độ",
    subtitle:
      "Từ sinh viên ôn thi học kỳ, nhà nghiên cứu đọc hàng trăm bài báo đến kỹ sư xây dựng kho tri thức độc lập kéo dài nhiều thập kỷ.",
    personas: [
      {
        role: "Sinh viên & Ôn thi",
        headline: "Gom cả học kỳ vào một môn học & vá đúng lỗ hổng",
        desc: "Kết hợp giáo trình PDF, slide PPTX và bài giảng YouTube. Luyện phiên học Fading Scaffold 15 phút/ngày, kiểm tra lỗ hổng tiên quyết trên /mastery và luyện đề Bloom.",
        bullets: [
          "Cross-Doc RAG đối chiếu slide giảng viên với giáo trình gốc",
          "Phát hiện ảo giác thông thạo nhờ chấm tự tin κ",
          "Xuất slide thuyết trình, báo cáo từ Artifact Studio",
        ],
        ctaHref: "/courses",
        ctaLabel: "Tạo môn học đầu tiên",
      },
      {
        role: "Nghiên cứu sinh & Đọc Paper",
        headline: "Phản biện sắc bén & theo dấu thay đổi nhận thức",
        desc: "Dùng /compare và /contradictions xuyên bài báo khoa học, tách rõ [Fact] khỏi [Speculation] bằng Epistemic Partner và lưu lịch sử quan điểm trong Bộ nhớ Cá nhân.",
        bullets: [
          "Trích dẫn xác minh [[unit:N]] nhảy thẳng về đoạn gốc",
          "Đồ thị tri thức nối supports / contradicts / refines",
          "Thử nghiệm N-of-1 kiểm chứng phương pháp học hiệu quả nhất",
        ],
        ctaHref: "/mastery",
        ctaLabel: "Mở Trung tâm Năng lực",
      },
      {
        role: "Kỹ sư & Người tự học",
        headline: "Đọc tài liệu kỹ thuật, chạy Python/SQL & giữ bí mật tuyệt đối",
        desc: "Lưu bài viết qua Web Clipper, chạy thử mã Python/JS/SQL ngay trong Code Sandbox, bật khóa local_only với Ollama cho tài liệu nội bộ và vẽ sơ đồ kiến trúc .drawio.",
        bullets: [
          "Code Sandbox (Pyodide WASM / Local Python / Live Preview)",
          "Khóa local_only chặn cứng Cloud AI ở tầng runtime",
          "Tìm kiếm FTS5 tiếng Việt tức thì trên hàng nghìn ghi chú",
        ],
        ctaHref: "/chat",
        ctaLabel: "Thử AI Chat & Sandbox",
      },
      {
        role: "Giảng viên & Chuyên gia tri thức",
        headline: "Biến kho đọc tích lũy thành tài sản chuẩn mở 20 năm",
        desc: "Soạn bài giảng PPTX, bảng tính XLSX có công thức trực tiếp trong Artifact Studio, giữ trọn provenance nguồn gốc và xuất gói mở pwkb-v1 bất cứ khi nào cần.",
        bullets: [
          "Chỉnh sửa Ribbon DOCX / XLSX / PPTX có Office QA kiểm lỗi",
          "Xuất gói mở pwkb-v1 đọc được không cần ứng dụng PageWise",
          "Không khóa hệ sinh thái · sao lưu 1 thư mục data/ duy nhất",
        ],
        ctaHref: "/settings",
        ctaLabel: "Xem Quản trị Chủ quyền",
      },
    ],
    faqTitle: "Câu hỏi thường gặp & Khắc phục sự cố",
    faqSubtitle:
      "Những câu hỏi quan trọng nhất về quyền riêng tư, chế độ không cần AI, gói mở pwkb-v1 và cách vận hành hằng ngày.",
    faqs: [
      {
        q: "PageWise có bắt buộc có API Key hay kết nối Internet không?",
        a: "Không. Bạn có thể đọc tài liệu đa định dạng, highlight, ghi chú Markdown/Canvas, tạo khung khái niệm từ mục lục, dùng Epistemic Partner dự phòng 0-AI và ôn thẻ nhớ FSRS hoàn toàn ngoại tuyến mà không cần API Key. Nếu muốn có AI mà vẫn ngoại tuyến 100%, hãy kết nối Ollama hoặc LM Studio cục bộ.",
      },
      {
        q: "Gói mở pwkb-v1 khác gì với sao lưu ZIP thông thường?",
        a: "Sao lưu ZIP phục vụ khôi phục nhanh nguyên trạng PageWise (có giới hạn kích thước tiện lợi). Còn gói mở Open Knowledge Bundle (pwkb-v1) xuất thẳng ra thư mục cục bộ không bị trần 64MB, gồm Markdown + YAML frontmatter, JSON-LD, JSONL, tệp tài liệu gốc, tệp SCHEMA.md tự giải thích và mã kiểm tra toàn vẹn SHA-256 — bảo đảm 20 năm sau bạn vẫn đọc được mọi tri thức mà không cần cài PageWise.",
      },
      {
        q: "Khóa Local-Only hoạt động như thế nào để bảo vệ tài liệu mật?",
        a: "Khi bạn bật Local-Only cho một tài liệu, ghi chú hoặc môn học tại /settings, tầng runtime AI (resolveAiTaskRuntime) sẽ chặn cứng mọi yêu cầu gửi ra nhà cung cấp Cloud AI và chỉ cho phép chạy với endpoint loopback cục bộ như Ollama hoặc LM Studio. Ngoài ra, Cascade Purge cho phép xóa sạch mọi dấu vết khỏi SQLite, FTS5, vector, log AI và ổ đĩa kèm VACUUM.",
      },
      {
        q: "Tại sao cùng một bài học mà Trang đọc báo 100%, Thẻ nhớ đã hẹn ngày ôn, nhưng Bản đồ Năng lực vẫn chưa xác nhận vững?",
        a: "Đây là thiết kế sư phạm cốt lõi của PageWise: Trang đọc chỉ đo tiến độ lướt chữ, FSRS đo lịch ôn từng thẻ, còn Mô hình Người học Dài hạn (/mastery) chỉ nâng cấp 'Đã chứng thực' khi bạn có đủ bằng chứng tự truy hồi không cần gợi ý và đúng sau độ trễ thời gian — giúp tránh ảo giác thông thạo.",
      },
      {
        q: "Cập nhật phiên bản mới từ GitHub có làm mất sách, ghi chú hay thẻ nhớ cũ không?",
        a: "Không. Toàn bộ dữ liệu nằm trong thư mục data/ tách biệt với mã nguồn. Chỉ cần tắt app (Ctrl+C), sao lưu dự phòng thư mục data/, chạy git pull origin main rồi khởi chạy lại — PageWise tự chạy Drizzle migration an toàn mà vẫn giữ nguyên 100% dữ liệu cũ. Lưu ý tuyệt đối không chạy lệnh git clean -fdx.",
      },
      {
        q: "Trang web tôi dán URL bị trắng nội dung hoặc cổng 3000 đang bị ứng dụng khác chiếm thì làm sao?",
        a: "Với trang web render bằng JavaScript, hãy chạy 1 lần npm run browser:install và chọn chế độ Automatic hoặc Run JavaScript khi nhập URL. Với cổng 3000 bị bận, trình khởi chạy PageWise sẽ tự động chọn cổng trống trong khoảng 3001–3020 và in chính xác địa chỉ ra cửa sổ Terminal.",
      },
    ],
  },
  ctaFooter: {
    badge: "Sẵn sàng làm chủ tri thức của bạn",
    title: "Bắt đầu không gian học tập sâu & bền vững 20 năm ngay hôm nay",
    subtitle:
      "Mở ngay không gian làm việc PageWise trên máy bạn — nạp cuốn sách đầu tiên, chạy phiên học 10 phút hoặc thử sức với Artifact Studio & Code Sandbox.",
    primaryCta: "Mở Dashboard ngay",
    secondaryCta: "Cấu hình AI & Chủ quyền",
    quickLinksTitle: "Truy cập nhanh trong ứng dụng",
    quickLinks: [
      { label: "Tổng quan", href: "/" },
      { label: "Phiên học", href: "/study" },
      { label: "Năng lực 5 Trụ cột", href: "/mastery" },
      { label: "Thư viện", href: "/library" },
      { label: "Môn học", href: "/courses" },
      { label: "AI Chat & Sandbox", href: "/chat" },
      { label: "Kho ghi chú", href: "/notes" },
      { label: "Thẻ nhớ FSRS", href: "/flashcards" },
      { label: "Cài đặt", href: "/settings" },
    ],
    stackNote:
      "Next.js 15 · React 19 · SQLite FTS5 + sqlite-vec · Drizzle ORM · ts-fsrs · Pyodide · pwkb-v1 · 5-Pillar Eval",
    tagline: "Không gian đọc sâu, tư duy độc lập & chủ quyền tri thức 20 năm — Local-First.",
  },
};
