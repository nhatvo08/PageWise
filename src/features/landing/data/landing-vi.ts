import type { LandingCopy } from "./landing-types";

export const LANDING_VI: LandingCopy = {
  nav: {
    features: "Tính năng",
    workflow: "Quy trình học",
    architecture: "Local-First",
    useCases: "Ứng dụng",
    openWorkspace: "Mở Workspace",
    themeLabel: "Giao diện",
    langToggleAria: "Chuyển sang tiếng Anh",
  },
  hero: {
    badge: "Local-First · Hybrid RAG (FTS5 + Vector) · FSRS",
    titleStart: "Biến mọi trang sách thành ",
    titleEmphasis: "tri thức sống",
    titleEnd: " cùng gia sư AI",
    subtitle:
      "PageWise hợp nhất đọc sâu đa định dạng, hỏi đáp AI có trích dẫn từng đoạn, ghi chú liên kết kiểu Canvas, Artifact Studio và ôn tập ngắt quãng FSRS — chạy hoàn toàn trên máy tính của bạn.",
    primaryCta: "Vào không gian học tập",
    secondaryCta: "Khám phá tính năng",
    formatsLabel: "Hỗ trợ gốc:",
    trustPoints: [
      "100% lưu cục bộ bằng SQLite",
      "Không cần tài khoản · BYOK",
      "Tương thích Ollama ngoại tuyến",
    ],
    previewTabs: [
      { id: "studio", label: "Đọc sâu & Gia sư AI", badge: "Split-Pane" },
      { id: "artifacts", label: "Artifact Studio", badge: "DOCX · XLSX · PPTX" },
      { id: "notes", label: "Kho ghi chú & Canvas", badge: "Graph" },
      { id: "fsrs", label: "Thẻ nhớ FSRS", badge: "Ôn tập" },
    ],
  },
  bento: {
    eyebrow: "Hệ sinh thái học tập chủ động",
    title: "Mọi công cụ nghiên cứu sâu trong một giao diện duy nhất",
    subtitle:
      "Không còn nhảy qua lại giữa trình đọc PDF, ứng dụng ghi chú, trình tạo thẻ nhớ và khung chat AI rời rạc.",
    cards: {
      reader: {
        tag: "Trình đọc đa định dạng",
        title: "Đọc, bôi màu và hỏi AI ngay trên từng dòng chữ",
        desc: "Hỗ trợ PDF kèm lớp văn bản & OCR, EPUB, Word, Markdown, bài báo web (chạy cả JS) và PowerPoint bản gốc. Bôi đen bất kỳ đoạn nào để giải thích, dịch thuật hoặc tạo thẻ nhớ tức thì.",
        formats: ["PDF", "EPUB", "PPTX", "DOCX", "MD", "HTML"],
      },
      courses: {
        tag: "Cross-Doc RAG",
        title: "Môn học & Đề thi tổng hợp xuyên tài liệu",
        desc: "Gom giáo trình, slide bài giảng và bài báo khoa học vào một môn học. Hỏi đáp xuyên suốt mọi tài liệu, tạo đề thi theo thang Bloom và theo dõi độ thành thạo từng chương.",
        sampleDocs: ["Giao_trinh_Xac_suat.pdf", "Slide_Tuan_04.pptx", "Bai_bao_Bayes.md"],
        sampleBadge: "3 nguồn liên kết · Trích dẫn xác minh",
      },
      notes: {
        tag: "Notes Vault & Canvas",
        title: "Liên kết tri thức hai chiều & Bảng trắng vô hạn",
        desc: "Soạn Markdown hỗ trợ KaTeX và Mermaid, liên kết [[wikilink]] tới tận từng đoạn (^block-id), tìm kiếm bằng toán tử FTS5 và chuyển trực tiếp thành sơ đồ Canvas (nhập/xuất cả .drawio).",
        sampleQuery: 'tag:#ai task:open link:"Đồ thị"',
      },
      fsrs: {
        tag: "Spaced Repetition",
        title: "Khắc sâu trí nhớ bằng thuật toán FSRS",
        desc: "Biến highlight và ghi chú thành thẻ Hỏi–Đáp, điền khuyết (Cloze) hoặc che ảnh (Image Occlusion). Lên lịch ôn tối ưu bằng ts-fsrs và hỗ trợ xuất sang Anki (.apkg).",
        retentionLabel: "Độ ghi nhớ mục tiêu 94%",
        dueLabel: "18 thẻ đến hạn hôm nay",
      },
      artifacts: {
        tag: "Artifact Studio",
        title: "Tạo, chỉnh sửa và xuất tệp Office & biểu đồ ngay trong chat",
        desc: "Yêu cầu AI tạo bảng tính XLSX có công thức, báo cáo DOCX, slide PPTX, biểu đồ tương tác hay thiết kế SVG nhiều lớp — sửa trực tiếp, so sánh Diff giữa các phiên bản và xuất tệp chuẩn.",
        types: ["DOCX", "XLSX", "PPTX", "Charts", "SVG", "Mermaid", "React"],
      },
      video: {
        tag: "Học qua Video YouTube",
        title: "Biến bài giảng YouTube thành bài học có mốc thời gian",
        desc: "Tự động lấy phụ đề hoặc dùng Gemini chép lời & phân tích hình ảnh. Nhấn mốc thời gian để tua, lặp đoạn, tự kiểm tra kiến thức và hỏi gia sư AI bám sát từng phút video.",
        timestampLabel: "04:18 · Định lý Bayes trực quan",
        captionSample: "Cập nhật xác suất hậu nghiệm khi có bằng chứng mới…",
      },
    },
  },
  workflow: {
    eyebrow: "Vòng lặp học tập khép kín",
    title: "Từ một tệp tài liệu thô đến sự thông hiểu bền vững",
    subtitle:
      "PageWise được thiết kế dựa trên khoa học nhận thức: đọc chủ động, truy hồi kiến thức và ôn tập ngắt quãng.",
    steps: [
      {
        number: "01",
        shortTitle: "Nhập mọi nguồn",
        title: "Kéo thả sách, slide, URL hoặc video YouTube",
        desc: "PageWise tự động phân tách tài liệu thành các đơn vị kiến thức (units), lập chỉ mục toàn văn FTS5 và nhúng vector cục bộ để sẵn sàng truy vấn tốc độ mili-giây.",
        highlights: [
          "Nhận diện cấu trúc mục lục & chương tự động",
          "Tiện ích Web Clipper lưu bài viết web một chạm",
          "Nhập bài giảng YouTube kèm phụ đề & phân đoạn",
        ],
        routeHref: "/library",
        routeLabel: "Mở Thư viện",
      },
      {
        number: "02",
        shortTitle: "Đọc sâu & Hỏi AI",
        title: "Phân tích sâu cùng gia sư AI theo 4 chế độ sư phạm",
        desc: "Chọn chế độ Chuẩn, Socratic (gợi mở tư duy), Trực quan hoặc Luyện thi. Mọi câu trả lời đều kèm thẻ trích dẫn [[unit:N]] bấm vào là nhảy thẳng về đúng trang gốc.",
        highlights: [
          "Bôi đen văn bản để giải thích nhanh & tạo ví dụ",
          "Hỏi đáp xuyên nhiều tài liệu trong không gian Môn học",
          "Hiển thị công thức KaTeX và sơ đồ Mermaid tương tác",
        ],
        routeHref: "/courses",
        routeLabel: "Khám phá Môn học",
      },
      {
        number: "03",
        shortTitle: "Ghi chú & Studio",
        title: "Tổng hợp ghi chú, sơ đồ Canvas và học liệu Artifact",
        desc: "Kết nối ý tưởng trong kho ghi chú cá nhân, kiểm tra độ hiểu bằng phương pháp Feynman và dùng Artifact Studio để tạo slide, bảng tính hay sơ đồ tóm tắt có thể chỉnh sửa.",
        highlights: [
          "Liên kết hai chiều [[wikilink]] & nhúng đoạn văn bản",
          "Kiểm tra sự thay đổi bằng AI Diff trước khi áp dụng",
          "Xuất trực tiếp ra DOCX, XLSX, PPTX, PNG hoặc SVG",
        ],
        routeHref: "/notes",
        routeLabel: "Mở Kho ghi chú",
      },
      {
        number: "04",
        shortTitle: "Ôn tập & Làm chủ",
        title: "Ghi nhớ dài hạn với FSRS, Quiz và Study Coach",
        desc: "Không còn học trước quên sau. Hệ thống tự tạo thẻ nhớ từ highlight, sinh đề thi trắc nghiệm lẫn tự luận và chỉ rõ những chương bạn còn yếu để tập trung ôn tập.",
        highlights: [
          "Thuật toán FSRS tối ưu lịch nhắc đúng lúc sắp quên",
          "Theo dõi chuỗi ngày học, mục tiêu phút/ngày & Mastery",
          "Xuất bộ thẻ sang Anki (.apkg) bất cứ khi nào cần",
        ],
        routeHref: "/flashcards",
        routeLabel: "Vào ôn Thẻ nhớ",
      },
    ],
  },
  architecture: {
    eyebrow: "Kiến trúc Local-First & Minh bạch",
    title: "Dữ liệu của bạn nằm gọn trên ổ cứng của bạn",
    subtitle:
      "Không thuê bao ẩn, không khóa hệ sinh thái, không gửi thư viện sách lên máy chủ bên thứ ba. Bạn làm chủ hoàn toàn cơ sở dữ liệu SQLite và lựa chọn mô hình AI của riêng mình.",
    pillars: [
      {
        title: "Cơ sở dữ liệu SQLite + Hybrid RAG",
        desc: "Kết hợp tìm kiếm toàn văn FTS5 và vector sqlite-vec ngay trong tệp pagewise.db cục bộ. Sao lưu toàn bộ thư viện chỉ bằng cách copy thư mục data.",
        metric: "0ms độ trễ mạng",
      },
      {
        title: "Tự do chọn AI & Mã hóa khóa API",
        desc: "Cắm khóa API OpenAI, Google Gemini, Anthropic Claude hoặc chạy 100% ngoại tuyến cùng Ollama. Khóa API được mã hóa an toàn ngay trên máy.",
        metric: "BYOK · Bảo mật cục bộ",
      },
      {
        title: "Khởi chạy một chạm mọi hệ điều hành",
        desc: "Script khởi động thông minh tự kiểm tra Node.js 24 LTS, tải runtime portable nếu cần, build tối ưu theo RAM máy và mở ngay trình duyệt.",
        metric: "Windows · macOS · Linux",
      },
    ],
    providersTitle: "Linh hoạt mọi nhà cung cấp AI",
    providersSubtitle: "Chuyển đổi mô hình cho Chat, Vision và Embedding ngay trong Cài đặt.",
    providers: [
      { name: "Google Gemini", role: "Chat · Vision · Video", badge: "Đa phương thức" },
      { name: "OpenAI", role: "GPT & Reasoning", badge: "Tốc độ cao" },
      { name: "Anthropic Claude", role: "Phân tích & Viết sâu", badge: "Tư duy dài" },
      { name: "Ollama Local", role: "100% Ngoại tuyến", badge: "Miễn phí · Riêng tư" },
      { name: "OpenAI-Compatible", role: "vLLM · LM Studio · Router", badge: "Tùy biến" },
    ],
    quickstart: {
      title: "Chạy cục bộ trong chưa đầy 1 phút",
      subtitle: "Không cần Docker phức tạp, không cần cấu hình biến môi trường hay cơ sở dữ liệu ngoài.",
      copied: "Đã sao chép",
      copy: "Sao chép",
      tabs: [
        {
          id: "windows",
          label: "Windows",
          command: ".\\start.bat",
          note: "Nhấp đúp start.bat — tự động tải Node 24 LTS portable nếu máy chưa cài và mở localhost:3000.",
        },
        {
          id: "unix",
          label: "macOS / Linux",
          command: "./start.sh",
          note: "Hoặc nhấp đúp start.command trên macOS. Tự động cài gói, tối ưu bộ nhớ build và khởi chạy.",
        },
        {
          id: "terminal",
          label: "Node.js CLI",
          command: "npm start -- --open",
          note: "Dành cho máy đã có Node.js 24 LTS. Dùng npm run doctor để kiểm tra môi trường bất cứ lúc nào.",
        },
      ],
    },
  },
  useCases: {
    eyebrow: "Thiết kế cho người học nghiêm túc",
    title: "Phù hợp cho mọi hành trình chinh phục tri thức",
    subtitle:
      "Dù bạn đang ôn thi đại học, đọc tài liệu kỹ thuật hàng trăm trang hay xây dựng kho tri thức cá nhân suốt đời.",
    personas: [
      {
        role: "Sinh viên & Nghiên cứu sinh",
        headline: "Hệ thống hóa cả học kỳ chỉ trong một môn học",
        desc: "Gom giáo trình PDF, slide PPTX của giảng viên và bài giảng YouTube vào cùng một không gian. Tạo đề thi tổng hợp và ôn thẻ FSRS trước kỳ thi.",
        bullets: [
          "Hỏi đáp Cross-Doc RAG đối chiếu slide với giáo trình",
          "Theo dõi Study Coach để vá đúng chương còn yếu",
          "Xuất báo cáo, slide thuyết trình bằng Artifact Studio",
        ],
        ctaHref: "/courses",
        ctaLabel: "Tạo môn học đầu tiên",
      },
      {
        role: "Kỹ sư & Chuyên gia công nghệ",
        headline: "Đọc RFC, sách chuyên sâu và paper nhanh gấp đôi",
        desc: "Lưu bài viết kỹ thuật qua Web Clipper, bôi đen công thức toán hoặc kiến trúc để nhờ AI giải thích theo phong cách trực quan, rồi vẽ sơ đồ Canvas.",
        bullets: [
          "Chạy ngoại tuyến cùng Ollama cho tài liệu nội bộ",
          "Render công thức KaTeX, code highlight & Mermaid",
          "Tìm kiếm toàn văn FTS5 tức thì trên hàng nghìn ghi chú",
        ],
        ctaHref: "/library",
        ctaLabel: "Nhập tài liệu kỹ thuật",
      },
      {
        role: "Người đọc sách chuyên sâu",
        headline: "Đọc ít hơn nhưng nhớ và ứng dụng nhiều hơn",
        desc: "Không gian đọc tĩnh lặng với 3 giao diện Sáng / Tối / Sepia cùng font Newsreader chuẩn sách in. Mọi highlight đều sống tiếp trong mạng lưới ghi chú.",
        bullets: [
          "Tùy biến cỡ chữ, giãn dòng và phông chữ đọc sâu",
          "Trợ lý Socratic đặt câu hỏi ngược giúp phản biện sách",
          "Dữ liệu SQLite thuần — thuộc về bạn mãi mãi",
        ],
        ctaHref: "/notes",
        ctaLabel: "Khám phá Kho ghi chú",
      },
    ],
    faqTitle: "Câu hỏi thường gặp",
    faqs: [
      {
        q: "PageWise có cần kết nối Internet hoặc tài khoản đăng ký không?",
        a: "Không cần tài khoản. Bạn có thể đọc sách, highlight, ghi chú và ôn thẻ FSRS hoàn toàn ngoại tuyến. Nếu dùng Ollama làm nhà cung cấp AI cục bộ, ngay cả tính năng gia sư AI cũng hoạt động không cần Internet.",
      },
      {
        q: "Dữ liệu sách, ghi chú và khóa API của tôi được lưu ở đâu?",
        a: "Toàn bộ cơ sở dữ liệu (pagewise.db), tệp tải lên và tài nguyên ghi chú nằm trong thư mục ./data trên máy của bạn. Khóa API AI được mã hóa bằng khóa bí mật cục bộ trước khi lưu vào SQLite.",
      },
      {
        q: "PageWise hỗ trợ những định dạng tài liệu nào?",
        a: "Hỗ trợ đầy đủ PDF (có text layer & OCR), EPUB, Word (.docx), PowerPoint (.pptx giữ nguyên slide gốc lẫn chế độ văn bản), Markdown (.md), Plain Text (.txt), bài viết Web URL (kể cả trang render bằng JavaScript) và bài giảng YouTube.",
      },
      {
        q: "Tôi có thể chuyển đổi ngôn ngữ và giao diện đọc như thế nào?",
        a: "PageWise hỗ trợ song ngữ Việt – Anh cùng 3 chủ đề Tối (Dark), Sáng (Light) và Giấy ấm (Sepia). Bạn có thể thử chuyển ngay trên thanh điều hướng phía trên trang này!",
      },
    ],
  },
  ctaFooter: {
    badge: "Sẵn sàng bắt đầu",
    title: "Nâng tầm cách bạn đọc, hiểu và ghi nhớ từ hôm nay",
    subtitle:
      "Mở ngay không gian làm việc PageWise trên máy của bạn — tải lên cuốn sách đầu tiên hoặc tạo một ghi chú mới chỉ trong vài giây.",
    primaryCta: "Mở Dashboard ngay",
    secondaryCta: "Cấu hình AI trong Cài đặt",
    quickLinksTitle: "Truy cập nhanh trong ứng dụng",
    quickLinks: [
      { label: "Tổng quan", href: "/" },
      { label: "Thư viện", href: "/library" },
      { label: "Môn học", href: "/courses" },
      { label: "Kho ghi chú", href: "/notes" },
      { label: "Thẻ nhớ FSRS", href: "/flashcards" },
      { label: "AI Chat", href: "/chat" },
      { label: "Cài đặt", href: "/settings" },
    ],
    stackNote: "Xây dựng với Next.js 15 · React 19 · SQLite FTS5 + sqlite-vec · Drizzle ORM · ts-fsrs",
    tagline: "Không gian đọc sâu & học tập chủ động tích hợp AI — Local-First.",
  },
};
