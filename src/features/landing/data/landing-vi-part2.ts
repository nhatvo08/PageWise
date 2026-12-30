import type { LandingCopy } from "./landing-types";

export const LANDING_VI_PART2: Pick<LandingCopy, "handbook" | "commands"> = {
  handbook: {
    eyebrow: "Sổ tay Hướng dẫn Chi tiết Từng Phân hệ",
    title: "Cách vận hành mọi công cụ trong PageWise từ cơ bản đến chuyên sâu",
    subtitle:
      "Chọn từng chương bên dưới để xem quy trình thao tác cụ thể, mẹo thực chiến và cấu hình quan trọng của từng mô-đun trong dự án.",
    tipLabel: "Mẹo thực chiến",
    chapters: [
      {
        id: "ingest",
        number: "CH. 01",
        shortTitle: "Thư viện, Web JS & YouTube",
        title: "Nạp tài liệu đa định dạng, trang web JavaScript và bài giảng YouTube",
        subtitle:
          "Tất cả nguồn học liệu đều được phân tách thành các đơn vị kiến thức (units), lập chỉ mục toàn văn FTS5 tiếng Việt không dấu và nhúng vector sqlite-vec.",
        routeHref: "/library",
        routeLabel: "Mở Thư viện (/library)",
        callouts: [
          { label: "Định dạng tệp", value: "PDF (+OCR) · EPUB · PPTX · DOCX · MD · TXT · HTML" },
          { label: "Web Extractor", value: "Automatic · Run JavaScript (Playwright) · Static HTML" },
          { label: "YouTube Study", value: "6 chế độ nhập · tối đa 120 đoạn · hỗ trợ .srt/.vtt" },
        ],
        steps: [
          {
            title: "1. Đọc PowerPoint (PPTX) ở 2 chế độ Original & Text",
            detail:
              "Mặc định mở chế độ Original giữ nguyên bố cục slide gốc. Chuyển sang Text khi cần bôi đen, tìm kiếm từ khóa hoặc nhờ AI phân tích số liệu biểu đồ đã lập chỉ mục.",
          },
          {
            title: "2. Nhập bài viết web chạy JavaScript không bị mất chữ",
            detail:
              "Chế độ Automatic tự thử HTML tĩnh trước rồi tự động bật trình duyệt headless khi gặp trang SPA/JS. Chạy 1 lần lệnh npm run browser:install (trên Windows có thể tận dụng sẵn Edge).",
          },
          {
            title: "3. Học video YouTube có mốc thời gian & Self-check",
            detail:
              "Chọn chế độ Phụ đề/Chương (0 đồng AI) hoặc để Google Gemini Vision chép lời & phân tích slide hình ảnh. Nhấp mốc thời gian để tua, bật lặp đoạn khó và tự kiểm tra trước khi tạo thẻ nhớ.",
          },
        ],
        proTip:
          "Nếu nhập video dài bị gián đoạn giữa chừng, chỉ cần nhập lại cùng thiết lập trong cùng tab — PageWise tự động nối tiếp từ phân đoạn đã xử lý xong.",
      },
      {
        id: "reader",
        number: "CH. 02",
        shortTitle: "Trình đọc sâu & Gia sư AI",
        title: "Không gian đọc Split-Pane cùng gia sư AI trích dẫn từng đoạn",
        subtitle:
          "Khung trái là trình đọc tĩnh tại với 3 giao diện Sáng / Tối / Sepia và font Newsreader; khung phải là Study Studio hợp nhất Chat, Ghi chú, Thẻ nhớ, Quiz, Mindmap và Coach.",
        routeHref: "/library",
        routeLabel: "Chọn tài liệu để đọc",
        callouts: [
          { label: "Trích dẫn xác minh", value: "Thẻ [[unit:N]] nhảy thẳng về đúng đoạn gốc" },
          { label: "4 chế độ gia sư", value: "Standard · Socratic · Intuitive · Exam" },
          { label: "Công cụ Studio", value: "Feynman Check · Glossary · Cheatsheet · Mindmap" },
        ],
        steps: [
          {
            title: "1. Bôi đen để hỏi AI, tạo ghi chú hoặc đối chiếu tài liệu khác",
            detail:
              "Bôi đen bất kỳ đoạn văn nào trên khung đọc để giải thích nhanh, tạo thẻ nhớ tức thì hoặc bấm Đối chiếu tài liệu khác để nhảy sang đoạn liên quan trong cuốn sách khác.",
          },
          {
            title: "2. Chọn đúng chế độ sư phạm cho từng mục tiêu",
            detail:
              "Dùng Standard để giải thích mạch lạc bám nguồn; Socratic để AI đặt câu hỏi ngược buộc bạn tự suy luận; Intuitive cho ẩn dụ trực quan; Exam để chốt trọng tâm thi cử và bẫy hay gặp.",
          },
          {
            title: "3. Ghi chú song song & kiểm tra hiểu bài Feynman",
            detail:
              "Soạn ghi chú Markdown + KaTeX + Mermaid ngay cạnh trang sách, gắn [[unit:N|Nhãn]] và chạy Feynman Check để AI chỉ rõ điểm bạn giải thích còn mơ hồ hoặc thiếu căn cứ.",
          },
        ],
        proTip:
          "Dùng nút Quay lại của trình duyệt sau khi bấm Đối chiếu tài liệu khác để quay về đúng vị trí trang sách bạn đang đọc dở.",
      },
      {
        id: "study-courses",
        number: "CH. 03",
        shortTitle: "Phiên học, FSRS & Môn học",
        title: "Vòng lặp ôn tập Fading Scaffold, Thẻ nhớ FSRS & Môn học đa nguồn",
        subtitle:
          "Kết hợp khoa học truy hồi chủ động (/study, /flashcards) với tổng hợp kiến thức xuyên nhiều tài liệu trong cùng một môn học (/courses).",
        routeHref: "/study",
        routeLabel: "Mở Phiên học (/study)",
        callouts: [
          { label: "Fading Scaffold", value: "Giảm dần gợi ý L4 → L1 & chấm tự tin κ" },
          { label: "Thuật toán ôn", value: "ts-fsrs (Again / Hard / Good / Easy) · xuất .apkg" },
          { label: "Cross-Doc RAG", value: "/compare · /contradictions · Deep Research · Audio" },
        ],
        steps: [
          {
            title: "1. Bắt đầu phiên học 5–30 phút ngay tại Tổng quan / Phiên học",
            detail:
              "PageWise tự ghép thẻ FSRS đến hạn, khái niệm yếu và bài truy hồi không gợi ý. Chấm mức độ tự tin trước khi mở đáp án để phát hiện nhóm 'rất tự tin nhưng sai'.",
          },
          {
            title: "2. Gom cả học kỳ vào một Môn học (/courses)",
            detail:
              "Gom giáo trình PDF, slide PPTX và bài giảng YouTube để hỏi đáp xuyên sách, rẽ nhánh hội thoại (Branch), dựng Đồ thị Tri thức, tạo Đề thi tổng hợp và nghe Audio tóm tắt.",
          },
          {
            title: "3. Duyệt mọi thay đổi học liệu qua Action Card",
            detail:
              "Khi AI đề xuất thêm thẻ nhớ, cập nhật kế hoạch học hay tạo đề thi trong Môn học, PageWise luôn hiện Action Card xác nhận để bạn kiểm soát 100% trước khi ghi vào SQLite.",
          },
        ],
        proTip:
          "Khi bật PageWise trong mạng LAN, mở trình duyệt điện thoại và chọn 'Add to Home Screen' để ôn thẻ nhớ FSRS mượt như ứng dụng di động.",
      },
      {
        id: "studio-sandbox",
        number: "CH. 04",
        shortTitle: "Artifact Studio & Sandbox",
        title: "Soạn tệp Office chuẩn Ribbon, chạy Code Sandbox & mở rộng MCP",
        subtitle:
          "Biến AI Chat (/chat) thành phòng làm việc kỹ thuật toàn năng: tạo tài liệu Office sửa trực tiếp, thực thi mã Python/JS/SQL cô lập và cài đặt Plugin AI / máy chủ MCP.",
        routeHref: "/chat",
        routeLabel: "Mở AI Chat (/chat)",
        callouts: [
          { label: "Artifact Studio", value: "DOCX · XLSX (Formulas) · PPTX · SVG · React · .ics" },
          { label: "Code Sandbox", value: "IDE + Notebook · Pyodide WASM / Local Python · SQL" },
          { label: "Extension Studio", value: "Playbook 10 giây · Plugin JSON · Máy chủ MCP" },
        ],
        steps: [
          {
            title: "1. Tạo, chỉnh sửa Ribbon, kiểm tra Office QA & xuất tệp",
            detail:
              "Gõ /artifact <yêu cầu> để tạo DOCX (phân trang, bình luận lề), XLSX (công thức SUMIF/VLOOKUP, định dạng VND), PPTX đa lớp (trình chiếu toàn màn hình). Kiểm lỗi bằng Office QA Banner, so sánh Diff giữa các phiên bản rồi gõ /export.",
          },
          {
            title: "2. Chạy mã thực thi thật trong Code Sandbox (IDE & Notebook)",
            detail:
              "Chạy Python ngay trên trình duyệt bằng Pyodide WASM hoặc Local Python (bắt tự động biểu đồ matplotlib), Live Preview HTML/JSX/TSX/SVG, truy vấn SQL trực tiếp trên tệp CSV/JSON/XLSX/SQLite, bật Strict Offline, lưu Snapshot và tải toàn bộ workspace .zip.",
          },
          {
            title: "3. Cài Playbook trong 10 giây & kết nối máy chủ MCP",
            detail:
              "Vào Tùy chỉnh Chat AI → Extension Studio để cài nhanh bộ lệnh /critique, /exam-drill, /exec-brief, /atomic-notes hoặc nhập plugin JSON & kết nối công cụ ngoài qua giao thức MCP.",
          },
        ],
        proTip:
          "Trong Artifact Studio, nhấn Ctrl+S để tạo phiên bản mới có thể hoàn tác và đối chiếu Diff; dấu ● nhắc bạn khi tài liệu đang có chỉnh sửa chưa lưu.",
      },
      {
        id: "notes-clipper",
        number: "CH. 05",
        shortTitle: "Ghi chú, Canvas & Clipper",
        title: "Bộ não thứ hai với liên kết từng đoạn, Canvas .drawio & Web Clipper",
        subtitle:
          "Mọi ghi chú Markdown, công thức KaTeX, sơ đồ Mermaid và kết quả tìm kiếm FTS5 đều có thể chuyển thành sơ đồ tư duy trực quan và liên kết ngược về trang sách gốc.",
        routeHref: "/notes",
        routeLabel: "Mở Kho ghi chú (/notes)",
        callouts: [
          { label: "Liên kết sâu", value: "[[Tên ghi chú#^ma-doan]] & nhúng ![[Note#^id]]" },
          { label: "Canvas & Draw.io", value: "1 chạm từ tìm kiếm → Canvas · nhập/xuất .drawio" },
          { label: "Web Clipper", value: "Tiện ích Chrome/Edge tại extensions/pagewise-clipper" },
        ],
        steps: [
          {
            title: "1. Neo mã đoạn ^block-id và nhúng chéo tri thức",
            detail:
              "Gắn ^ma-doan ở cuối bất kỳ đoạn văn nào để liên kết chính xác bằng [[Đồ thị#^canh-1|Định nghĩa]] hoặc nhúng nguyên nội dung đoạn sang ghi chú khác với ![[Đồ thị#^canh-1]].",
          },
          {
            title: "2. Lọc nâng cao bằng FTS5 rồi bấm Tạo Canvas",
            detail:
              "Dùng các toán tử như tag:#ai, path:\"Dự án\", task:open, property:status=\"Đang làm\", link:\"Đồ thị\", is:pinned — sau đó nhấn Tạo Canvas để bày tự động toàn bộ ghi chú và mũi tên liên kết.",
          },
          {
            title: "3. Cài tiện ích Web Clipper cho Chrome / Edge",
            detail:
              "Bật Developer mode → Load unpacked thư mục extensions/pagewise-clipper → vào /settings?tab=diagnostics tạo token → chuột phải mọi đoạn bôi đen trên web để lưu thẳng về PageWise.",
          },
        ],
        proTip:
          "Tất cả tìm kiếm FTS5 trong Kho ghi chú tự động chuẩn hóa tiếng Việt không dấu và không phân biệt chữ hoa/thường.",
      },
      {
        id: "ai-sovereignty",
        number: "CH. 06",
        shortTitle: "AI, Chủ quyền & PAGEWISE.md",
        title: "Cấu hình đa nhà cung cấp AI, Chủ quyền dữ liệu & Giáo trình 365 ngày",
        subtitle:
          "Linh hoạt đổi model cho từng tác vụ, bảo vệ dữ liệu nhạy cảm bằng khóa local_only và học làm chủ cả dự án bằng chính cuốn giáo trình tích hợp sẵn.",
        routeHref: "/settings",
        routeLabel: "Mở Cài đặt (/settings)",
        callouts: [
          { label: "Ghi đè 3 tầng", value: "Toàn cục → Môn học → Tài liệu + Chuỗi Fallback" },
          { label: "Bảo mật cục bộ", value: "Mã hóa API key bằng data/.secret · khóa local_only" },
          { label: "Giáo trình tích hợp", value: "docs/PAGEWISE.md (18 chương · 365 ngày thực hành)" },
        ],
        steps: [
          {
            title: "1. Tách model riêng cho Chat, Vision/Video và Embedding",
            detail:
              "Phối hợp linh hoạt: ví dụ dùng Gemini cho Vision/YouTube, Claude/GPT cho phân tích sâu, hoặc bấm 'Áp dụng cấu hình tối ưu Local AI' cho Ollama/LM Studio (8.192 token, timeout >= 180s, sửa JSON chặt).",
          },
          {
            title: "2. Khóa Local-Only & Xuất gói chuẩn mở pwkb-v1 định kỳ",
            detail:
              "Đánh dấu Local-Only cho tài liệu mật để chặn cứng việc gửi dữ liệu ra Cloud AI. Xuất thư mục pwkb-v1 (Markdown + JSON-LD + JSONL + tệp gốc + SCHEMA.md) và kiểm chứng bằng SHA-256.",
          },
          {
            title: "3. Nạp trực tiếp docs/PAGEWISE.md vào chính PageWise",
            detail:
              "Kho mã nguồn đi kèm cuốn giáo trình đời thường 18 chương & lịch luyện tay 365 ngày tại docs/PAGEWISE.md — bạn có thể nạp thẳng vào Thư viện để đọc sâu và thực hành ngay.",
          },
        ],
        proTip:
          "Sao lưu nhanh chỉ cần chép nguyên thư mục data/ ra ổ đĩa ngoài. Để lưu trữ bền vững 20 năm không phụ thuộc phần mềm, hãy dùng tính năng xuất gói mở pwkb-v1.",
      },
    ],
  },
  commands: {
    eyebrow: "Bảng Tra cứu Nhanh Power-User",
    title: "Lệnh Slash, Toán tử tìm kiếm FTS5 & Phím tắt hệ thống",
    subtitle:
      "Lọc nhanh theo ngữ cảnh để nắm trọn các lối tắt mạnh mẽ nhất trong AI Chat, Môn học, Tư duy Độc lập và Kho ghi chú.",
    searchPlaceholder: "Tìm lệnh, toán tử hoặc phím tắt (VD: /artifact, tag:, Ctrl+K)...",
    emptyText: "Không tìm thấy lệnh phù hợp với từ khóa vừa nhập.",
    filterLabels: {
      all: "Tất cả",
      chat: "AI Chat & Artifact",
      courses: "Môn học (Cross-Doc)",
      epistemic: "Tư duy Độc lập",
      fts: "Tìm kiếm FTS5",
      shortcuts: "Phím tắt",
    },
    items: [
      {
        syntax: "/artifact <yêu cầu>",
        category: "chat",
        scope: "AI Chat (/chat)",
        desc: "Tạo tài liệu DOCX, XLSX có công thức, PPTX đa lớp, SVG, Mermaid, React hoặc .ics có thể chỉnh sửa trực tiếp.",
      },
      {
        syntax: "/export <tên tệp>",
        category: "chat",
        scope: "AI Chat (/chat)",
        desc: "Xuất phiên bản mới nhất của Artifact hiện tại thành tệp .docx, .xlsx, .pptx, .png hoặc .svg tải về máy.",
      },
      {
        syntax: "/exec-brief · /atomic-notes",
        category: "chat",
        scope: "Playbook Extension",
        desc: "Tóm tắt điều hành ngắn gọn hoặc tách kiến thức dài thành các ghi chú nguyên tử dễ liên kết hai chiều.",
      },
      {
        syntax: "/exam-drill",
        category: "chat",
        scope: "Playbook Extension",
        desc: "Luyện đề chuyên sâu theo mục tiêu và chấm giải thích chi tiết từng lỗ hổng tư duy.",
      },
      {
        syntax: "/compare",
        category: "courses",
        scope: "Môn học (/courses)",
        desc: "Lập bảng so sánh quan điểm, định nghĩa hoặc phương pháp giữa nhiều tài liệu trong cùng môn học.",
      },
      {
        syntax: "/contradictions",
        category: "courses",
        scope: "Môn học & Mastery",
        desc: "Phát hiện điểm mâu thuẫn giữa các nguồn học liệu hoặc xung đột với Quan điểm trong Bộ nhớ Cá nhân.",
      },
      {
        syntax: "/summarize · /quiz · /flashcards",
        category: "courses",
        scope: "Môn học (/courses)",
        desc: "Tóm tắt cấu trúc toàn môn, sinh câu hỏi luyện tập hoặc bộ thẻ nhớ FSRS xuyên nhiều tài liệu.",
      },
      {
        syntax: "/critique",
        category: "epistemic",
        scope: "Epistemic Partner",
        desc: "Phản biện phác thảo lập luận của bạn và gắn nhãn rõ [Fact], [Inference], [Speculation], [Limit].",
      },
      {
        syntax: "/assumptions",
        category: "epistemic",
        scope: "Epistemic Partner",
        desc: "Vạch rõ các giả định ngầm chưa được kiểm chứng ẩn sau kết luận hoặc quyết định của bạn.",
      },
      {
        syntax: "/steelman",
        category: "epistemic",
        scope: "Epistemic Partner",
        desc: "Dựng lập luận phản bác sắc bén và công bằng nhất để thử thách độ vững chắc của quan điểm hiện tại.",
      },
      {
        syntax: "tag:#ai -tag:archive",
        category: "fts",
        scope: "Kho ghi chú (/notes)",
        desc: "Lọc ghi chú theo thẻ #ai (gồm cả thẻ con như ai/rag) và loại trừ thẻ archive.",
      },
      {
        syntax: 'path:"Dự án/Tuần 1" task:open',
        category: "fts",
        scope: "Kho ghi chú (/notes)",
        desc: "Lọc ghi chú trong thư mục cụ thể đang còn đầu việc Markdown [ ] chưa hoàn thành.",
      },
      {
        syntax: 'property:status="Đang làm" link:"Đồ thị"',
        category: "fts",
        scope: "Kho ghi chú (/notes)",
        desc: "Kết hợp lọc thuộc tính frontmatter với liên kết tới một ghi chú đích; hỗ trợ thêm is:pinned, is:daily, is:linked.",
      },
      {
        syntax: "Ctrl + K / ⌘ + K",
        category: "shortcuts",
        scope: "Toàn ứng dụng",
        desc: "Mở thanh Tìm nhanh (Command Palette) để nhảy tới tài liệu, môn học, ghi chú, tạo nhanh hoặc đổi theme.",
      },
      {
        syntax: "Ctrl + S · Ctrl + Z",
        category: "shortcuts",
        scope: "Artifact Studio & Notes",
        desc: "Lưu phiên bản mới (tạo snapshot so sánh Diff) hoặc hoàn tác chỉnh sửa trong trình soạn thảo.",
      },
      {
        syntax: "[[Note#^block-id]] · ![[Note#^id]]",
        category: "shortcuts",
        scope: "Kho ghi chú & Reader",
        desc: "Liên kết hoặc nhúng trực tiếp đúng một đoạn văn cụ thể thay vì cả trang ghi chú dài.",
      },
    ],
  },
};
