# PageWise

**PageWise** là không gian đọc sâu, ghi chú và học tập chủ động tích hợp AI, chạy hoàn toàn cục bộ (**local-first**) trên máy tính của bạn. Dự án được xây dựng với Next.js 15, React 19, SQLite (FTS5 + Vector RAG), Drizzle ORM, Vercel AI SDK và thuật toán lặp lại ngắt quãng FSRS.

> **Bảo mật & Riêng tư**: Dữ liệu tài liệu, ghi chú, lịch sử chat và khóa API (được mã hóa) đều nằm hoàn toàn trong thư mục `data/` trên máy tính cá nhân của bạn. Không cần tạo tài khoản, không cần cơ sở dữ liệu ngoài và không bắt buộc cấu hình AI để đọc tài liệu hay ghi chú.

---

## Mục lục

1. [Tính năng nổi bật](#1-tính-năng-nổi-bật)
2. [Cài đặt & Khởi chạy lần đầu](#2-cài-đặt--khởi-chạy-lần-đầu)
3. [Hướng dẫn sử dụng toàn diện](#3-hướng-dẫn-sử-dụng-toàn-diện)
   - [3.1. Cấu hình nhà cung cấp AI (`/settings`)](#31-cấu-hình-nhà-cung-cấp-ai-settings)
   - [3.2. Nhập tài liệu, trang web & YouTube (`/library`)](#32-nhập-tài-liệu-trang-web--youtube-library)
   - [3.3. Đọc sâu & Studio học tập (`/reader/[id]`)](#33-đọc-sâu--studio-học-tập-readerid)
   - [3.4. Quản lý Khóa học & AI Course (`/courses`)](#34-quản-lý-khóa-học--ai-course-courses)
   - [3.5. AI Chat, Artifact Studio & Plugin AI (`/chat`)](#35-ai-chat-artifact-studio--plugin-ai-chat)
   - [3.6. Kho Ghi chú & Canvas (`/notes`)](#36-kho-ghi-chú--canvas-notes)
   - [3.7. Ôn tập Flashcards FSRS (`/flashcards`)](#37-ôn-tập-flashcards-fsrs-flashcards)
   - [3.8. Tiện ích mở rộng Web Clipper](#38-tiện-ích-mở-rộng-web-clipper)
4. [Hướng dẫn cập nhật phiên bản mới từ GitHub](#4-hướng-dẫn-cập-nhật-phiên-bản-mới-từ-github)
   - [4.1. Chuẩn bị trước khi cập nhật](#41-chuẩn-bị-trước-khi-cập-nhật)
   - [4.2. Cách 1: Cập nhật bằng Git (`git pull`) — Khuyên dùng](#42-cách-1-cập-nhật-bằng-git-git-pull--khuyên-dùng)
   - [4.3. Cách 2: Cập nhật bằng file ZIP từ GitHub](#43-cách-2-cập-nhật-bằng-file-zip-từ-github)
   - [4.4. Lưu ý nâng cấp từ phiên bản cũ hơn](#44-lưu-ý-nâng-cấp-từ-phiên-bản-cũ-hơn)
   - [4.5. Quy trình đẩy bản cập nhật mới lên GitHub (dành cho nhà phát triển)](#45-quy-trình-đẩy-bản-cập-nhật-mới-lên-github-dành-cho-nhà-phát-triển)
5. [Sao lưu & Di chuyển dữ liệu sang máy khác](#5-sao-lưu--di-chuyển-dữ-liệu-sang-máy-khác)
6. [Biến môi trường & Truy cập mạng LAN](#6-biến-môi-trường--truy-cập-mạng-lan)
7. [Khắc phục sự cố (`npm run doctor`)](#7-khắc-phục-sự-cố-npm-run-doctor)
8. [Các lệnh phát triển & Tài liệu chuyên sâu](#8-các-lệnh-phát-triển--tài-liệu-chuyên-sâu)

---

## 1. Tính năng nổi bật

- **Thư viện & Trình đọc đa định dạng (`/library`, `/reader/[id]`)**: Hỗ trợ PDF, Markdown (`.md`), Văn bản thuần (`.txt`), Word (`.docx`), EPUB (`.epub`), PowerPoint (`.pptx`), trang web / HTML (hỗ trợ chạy JavaScript bằng trình duyệt headless) và video YouTube.
- **Studio học tập chia đôi màn hình (Split-Pane)**:
  - **AI Chat Tutor**: Chat RAG truyền phát trực tiếp (streaming) với các chế độ **Standard**, **Socratic**, **Intuitive** và **Exam**, có trích dẫn nội tuyến tới đúng đoạn tài liệu và quản lý nhiều phiên chat.
  - **Ghi chú & Đánh dấu**: Trình soạn thảo Markdown + KaTeX + Mermaid, trích dẫn đơn vị tài liệu (`[[unit:N|Nhãn]]`), mẫu ghi chú và trợ lý AI (tinh chỉnh, tóm tắt, kiểm tra Feynman, tạo flashcard).
  - **Flashcards FSRS (`/flashcards`)**: Thẻ hỏi–đáp (Q&A) và điền khuyết (Cloze) lên lịch ôn tập thông minh bằng `ts-fsrs`.
  - **Quiz AI**: Tạo câu hỏi trắc nghiệm và tự luận theo thang tư duy Bloom, chấm điểm bằng AI và ôn lại câu sai.
  - **Tóm tắt & Mindmap**: Tạo hướng dẫn học tập, bảng thuật ngữ (glossary), cheatsheet và sơ đồ tư duy Mermaid có thể xuất ra tệp.
  - **Study Coach**: Theo dõi mức độ nắm vững theo từng phần tài liệu và phát hiện điểm yếu cần ôn lại.
- **Khóa học & Trợ lý AI đa nguồn (`/courses`, `/courses/[id]`)**: Tổ chức nhiều tài liệu, bài giảng YouTube và nguồn học thành khóa học có cấu trúc; tích hợp **Course AI Agent** hỗ trợ đối chiếu đa nguồn (`/compare`, `/contradictions`, `/summarize`), nghiên cứu sâu (Deep Research), rẽ nhánh cuộc trò chuyện và truy cập trực tiếp **Studio học liệu** (Flashcards, Quiz, Đề thi thử, Đồ thị tri thức, Audio tóm tắt, Kế hoạch học tập).
- **AI Chat độc lập & Artifact Studio (`/chat`)**:
  - Tạo, chỉnh sửa trực tiếp với giao diện **Ribbon chuẩn Office** và xuất nhiều loại tài liệu ngay trong khung chat: **DOCX** (phân trang, bình luận lề, bảng biểu), **XLSX/CSV/TSV** (thanh công thức, bộ hàm nâng cao, định dạng có điều kiện, gộp ô), **PPTX** (biên tập slide đa lớp, hiệu ứng, trình chiếu), **Markdown, Bảng trắng, Biểu đồ, Thẻ học, HTML/React, Thiết kế SVG, Mermaid, LaTeX, Mã nguồn, Lịch ICS**.
  - Hỗ trợ kiểm tra chất lượng tự động (**Office QA**), chỉnh sửa cấu trúc bằng AI, lịch sử phiên bản, so sánh **Diff**, hoàn tác/làm lại và chèn biểu đồ/ảnh vào tệp Office.
  - Mở rộng bằng **Plugin AI** (lệnh slash `/`, Playbook mẫu, kỹ năng, công cụ cục bộ và máy chủ **MCP**).
- **Kho Ghi chú & Canvas (`/notes`)**: Quản lý ghi chú toàn cục với tìm kiếm nâng cao (`tag:`, `path:`, `task:`, `property:`, `link:`...), liên kết theo đoạn (`^block-id`), tạo **Canvas** sơ đồ trực quan từ kết quả tìm kiếm và nhập/xuất tệp `.drawio`.
- **Đa nhà cung cấp AI (`/settings`)**: Hỗ trợ OpenAI, Google Gemini, Anthropic, Ollama, LM Studio và các endpoint chuẩn **OpenAI-compatible / Responses API** (tự động thích ứng với proxy yêu cầu streaming hoặc giới hạn tham số).
- **Hệ thống đánh giá chất lượng 5 trụ cột (`evals/`)**: Kiểm chứng tự động chất lượng mã nguồn, E2E, RAG/AI/Office QA, hiệu năng và khả năng tiếp cận (WCAG 2A/2AA) qua `npm run eval:quick` và `npm run eval:standard`.
- **Giao diện song ngữ & Chủ đề**: Tiếng Việt / Tiếng Anh; giao diện Sáng (Light) / Tối (Dark) / Sepia; tích hợp trang giới thiệu (`/landing`) và Dashboard phiên học hằng ngày (`/`).

---

## 2. Cài đặt & Khởi chạy lần đầu

> **Lưu ý**: GitHub chỉ lưu trữ mã nguồn. Máy chủ Node.js và cơ sở dữ liệu SQLite của PageWise chạy trực tiếp trên máy tính của bạn (GitHub Pages không thể chạy ứng dụng này).

### Bước 1: Tải mã nguồn về máy

**Cách A — Dùng Git (Khuyên dùng để dễ cập nhật về sau):**

```bash
git clone https://github.com/nhatvo08/PageWise.git
cd PageWise
```

**Cách B — Tải file ZIP:**

Vào trang GitHub của dự án → nhấn **Code** → **Download ZIP** → giải nén vào một thư mục ngắn, không chứa ký tự đặc biệt (ví dụ `C:\pagewise` trên Windows hoặc `~/pagewise` trên macOS/Linux).

### Bước 2: Khởi chạy PageWise

#### Cách 1: Bộ khởi chạy 1 chạm (Khuyên dùng cho mọi máy)

Chạy tệp khởi chạy tương ứng với hệ điều hành của bạn trong thư mục dự án:

- **Windows**: Nhấp đúp `start.bat` (hoặc chạy `.\start.bat` trong PowerShell/CMD)
- **macOS**: Nhấp đúp `start.command` (hoặc chạy `./start.sh` trong Terminal)
- **Linux**: Chạy `./start.sh` (nếu cần cấp quyền: `chmod +x start.sh && ./start.sh`)

Nếu máy bạn chưa cài **Node.js 24 LTS** (hoặc đang cài bản Node số lẻ không tương thích với thư viện native `better-sqlite3`), bộ khởi chạy sẽ **tự động tải Node 24 LTS portable** vào `.pagewise/runtime/node-v24/` (có kiểm tra mã băm SHA-256), tự cài gói phụ thuộc, tự build và mở trình duyệt cho bạn.

#### Cách 2: Chạy bằng Terminal (`npm start`)

Nếu máy bạn đã cài sẵn **Node.js 24 LTS** (hoặc bản LTS chẵn mới hơn):

```bash
npm start
```

Hoặc để tự động mở trình duyệt:

```bash
npm start -- --open
```

Sau khi khởi động xong, mở trình duyệt tại [http://localhost:3000](http://localhost:3000).

**Cơ chế vận hành thông minh của trình chạy:**

- **Lần đầu tiên**: Cần kết nối Internet để tải thư viện, đồng bộ PDF worker và tạo bản build production (tự động điều chỉnh RAM và số luồng CPU theo cấu hình máy).
- **Các lần sau**: Tái sử dụng thư viện và bản build sẵn có nên khởi động rất nhanh, có thể dùng ngoại tuyến (trừ khi gọi AI đám mây).
- **Tự động đổi cổng**: Nếu cổng `3000` đã có ứng dụng khác sử dụng (và bạn không đặt biến `PORT`), PageWise tự chọn cổng trống tiếp theo (`3001`–`3020`) và in đường dẫn ra màn hình terminal.
- **Dừng ứng dụng**: Nhấn `Ctrl + C` trong cửa sổ terminal đang chạy PageWise.

---

## 3. Hướng dẫn sử dụng toàn diện

Trên Dashboard, chọn **Học tiếp hôm nay** và thời lượng 5, 10, 20 hoặc 30 phút. Mỗi bước có liên kết riêng. Khi đọc, bôi đen một cụm từ rồi chọn **Đối chiếu tài liệu khác** để tới đoạn liên quan. Dùng nút Quay lại của trình duyệt để trở về mục ban đầu.

### 3.1. Cấu hình nhà cung cấp AI (`/settings`)

Với Ollama hoặc LM Studio chạy trên máy, chọn **Áp dụng cấu hình tối ưu cho Local AI** trong biểu mẫu nhà cung cấp rồi lưu. Hãy chọn model đã cài trên máy. PageWise không tải model thay bạn.

Bạn có thể đọc tài liệu và ghi chú ngay mà không cần AI. Khi muốn dùng Chat AI, tạo Flashcard, Quiz, Tóm tắt, Artifact Studio hoặc chép lời YouTube:

1. Mở **Cài đặt (`/settings`)**.
2. Thêm nhà cung cấp AI mong muốn: **Google Gemini**, **OpenAI**, **Anthropic**, **Ollama / LM Studio** (chạy model cục bộ) hoặc **OpenAI-compatible** (hỗ trợ cả Chat Completions lẫn Responses API, tự động tương thích với các cổng API/proxy yêu cầu streaming hoặc loại bỏ tham số không hỗ trợ).
3. Nhập API key (hoặc URL cục bộ đối với Ollama) và lưu lại — khóa API được mã hóa bằng tệp `.secret` trong thư mục dữ liệu cục bộ.
4. Chọn model mặc định cho từng tác vụ (Chat, Vision/Đọc ảnh & Video, Embedding cho tìm kiếm ngữ nghĩa RAG).
5. (Tùy chọn) Chuyển ngôn ngữ giao diện **Tiếng Việt / English**, đổi theme **Sáng / Tối / Sepia** và cấu hình máy chủ **MCP / Quyền công cụ** cho AI Chat.

### 3.2. Nhập tài liệu, trang web & YouTube (`/library`)

Vào **Thư viện (`/library`)** để thêm tài liệu mới:

#### A. Tải tệp từ máy tính

Hỗ trợ kéo thả hoặc chọn tệp: `.pdf`, `.docx`, `.pptx`, `.epub`, `.md`, `.txt`, `.html`.

- **Lưu ý riêng cho PowerPoint (`.pptx`)**:
  - Mặc định mở ở chế độ **Original**: PageWise đọc trực tiếp tệp `.pptx` cục bộ trong trình duyệt và tự co giãn từng slide vừa khung đọc (áp dụng cho cả bài trình chiếu đã nhập trước đó).
  - Chuyển sang chế độ **Text** khi cần bôi đen, đọc nội dung văn bản đã trích xuất hoặc phân tích từng hình ảnh. Khi tìm kiếm trong tài liệu, trình đọc tự động mở chế độ này. Các lần nhập mới cũng lập chỉ mục cả nhãn và số liệu biểu đồ đã lưu đệm.
  - Phông chữ nhúng và phông có sẵn trên máy được ưu tiên sử dụng; một số biểu đồ nâng cao hoặc SmartArt có thể hiển thị hơi khác PowerPoint gốc. Tài nguyên ngoài bị bỏ qua để đảm bảo riêng tư.

#### B. Nhập bài viết từ URL (bao gồm trang dùng JavaScript)

Trong Thư viện hoặc hộp thoại thêm nguồn của Khóa học:

- **Automatic (Tự động)**: Tải HTML tĩnh trước. Nếu phát hiện trang trống, thông báo đang tải hoặc chỉ có tiêu đề kèm script, PageWise tự động thử lại bằng trình duyệt headless sạch.
- **Run JavaScript**: Chọn chế độ này nếu bản tải tĩnh chỉ lấy được một phần bài viết.
- **Static HTML only**: Bỏ qua trình duyệt headless, chỉ đọc HTML tĩnh.

**Cài đặt trình duyệt headless (chỉ cần chạy 1 lần):**

```bash
npm run browser:install
```

- Trên **Linux**, nếu thiếu thư viện hệ thống, chạy thêm: `npx playwright-core install --with-deps chromium --only-shell`.
- Trên **Windows**, PageWise cũng có thể tận dụng Microsoft Edge đã cài sẵn.
- Có thể đặt biến `PAGEWISE_CHROMIUM_PATH` để trỏ tới trình duyệt Chromium tin cậy trên máy, hoặc `PAGEWISE_URL_RENDER=0` để tắt hoàn toàn tính năng render web bằng trình duyệt.
- *Giới hạn*: Trình duyệt chỉ tải tài nguyên GET công khai (tối đa 20 giây), không lưu phiên đăng nhập. Với các trang yêu cầu đăng nhập hoặc có CAPTCHA, hãy sao chép nội dung bạn có quyền sử dụng và dán trực tiếp vào Thư viện kèm URL nguồn.

#### C. Học từ video YouTube

Dán đường dẫn một video YouTube vào Thư viện hoặc hộp thoại thêm nguồn khóa học:

- **Automatic**: Ưu tiên lấy phụ đề công khai. Nếu YouTube liệt kê phụ đề nhưng trả dữ liệu rỗng, PageWise sẽ mở bảng *Show transcript* công khai trong trình duyệt cô lập (không tải video, không dùng tài khoản đăng nhập). Nếu vẫn không có lời thoại, chế độ này sẽ gửi URL công khai tới model **Google Gemini Vision** đã cấu hình để chép lời (có thể phát sinh chi phí API). Nếu chưa cấu hình model phù hợp, PageWise vẫn có thể nhập mục lục chương (chỉ gồm tiêu đề).
- **Captions or chapters**: Chỉ lấy phụ đề hoặc chương, tránh gọi AI chép lời.
- **YouTube captions**: Yêu cầu có phụ đề và cho phép chọn tiếng Việt hoặc tiếng Anh.
- **Transcribe audio**: Bỏ qua phụ đề, chép lời thoại theo ngôn ngữ gốc bằng Google Gemini Vision.
- **Paste transcript or choose file**: Dán bản chép lời có mốc thời gian từ *Show transcript*, hoặc tải tệp `.srt`, `.vtt`, `.txt`.
- **Gemini · Speech and visuals**: Tạo dạng bài học có ghi chú AI về khái niệm, slide và minh họa hình ảnh trong video.

**Mẹo học với video trong trình đọc:**
- Trình nhập tương tác xử lý tối đa 120 đoạn (mỗi đoạn tối đa 3 phút). Nếu quá trình chép lời bị gián đoạn, bạn có thể nhập lại với cùng thiết lập trong cùng tab để tiếp tục từ các đoạn đã xong.
- Nhấp vào mốc thời gian để phát đúng đoạn trong trình phát nhúng, lặp lại một đoạn hoặc tạm dừng giữa các phần.
- Dùng mục **Self-check** để tự giải thích khái niệm trước khi xem lại nguồn, sau đó chuyển trực tiếp sang trình tạo Flashcard.

### 3.3. Đọc sâu & Studio học tập (`/reader/[id]`)

Nhấp vào bất kỳ tài liệu nào trong Thư viện để mở không gian đọc chia đôi màn hình:

- **Khung trái (Trình đọc)**: Đọc tài liệu, tra mục lục (TOC), đánh dấu trang (Bookmark), bôi đen văn bản để ghi chú hoặc hỏi nhanh AI.
- **Khung phải (Study Studio)**:
  - **Chat AI**: Hỏi đáp theo ngữ cảnh tài liệu đang đọc (RAG), đổi chế độ gia sư (Standard / Socratic / Intuitive / Exam) và nhấp vào trích dẫn để nhảy ngay tới đoạn gốc.
  - **Ghi chú**: Ghi chép song song, dùng AI Assist để trau chuốt, tóm tắt hoặc kiểm tra hiểu bài theo phương pháp Feynman.
  - **Flashcards / Quiz / Tóm tắt / Mindmap / Study Coach**: Tạo trực tiếp học liệu từ toàn bộ tài liệu hoặc từng chương/đơn vị cụ thể.

### 3.4. Quản lý Khóa học & AI Course (`/courses`)

Vào **Khóa học (`/courses`)** để tạo khóa học mới (ví dụ: *Học máy cơ bản*, *Kinh tế vi mô*), gom nhiều tài liệu, bài báo web và video YouTube vào một không gian học tập thống nhất (`/courses/[id]`):

- **AI Chat đa nguồn có trích dẫn**: Dùng các lệnh slash nhanh như `/compare` (bảng so sánh đa nguồn), `/contradictions` (kiểm tra mâu thuẫn giữa các tài liệu), `/summarize` (tóm tắt cấu trúc sâu), `/quiz` và `/flashcards`. Hỗ trợ rẽ nhánh cuộc trò chuyện (branch) và lưu điểm kiểm tra tiến trình.
- **Kết nối trực tiếp Studio học liệu**: AI có thể đọc và đề xuất cập nhật học liệu ngay trong khóa học (kèm thẻ xác nhận Action Card an toàn), bao gồm **Kế hoạch học tập**, **Flashcards**, **Quiz / Đề thi thử**, **Đồ thị tri thức (Knowledge Graph)**, **Deep Research** và **Audio tóm tắt**.

### 3.5. AI Chat, Artifact Studio & Plugin AI (`/chat`)

Mở **Tùy chỉnh Chat AI → Extension Studio → Plugin & thư viện → Thư viện mẫu**. Xem trước rồi cài Playbook. Gõ `/critique`, `/exam-drill`, `/exec-brief` hoặc `/atomic-notes` theo bộ đã cài.

Mở **Chat AI (`/chat`)** để trò chuyện độc lập với AI, làm việc với **Artifact Studio** và dùng các tiện ích mở rộng:

- **Artifact Studio (hỗ trợ bộ Office chuẩn Ribbon)**:
  - Dùng lệnh `/artifact <yêu cầu>` để tạo tài liệu chỉnh sửa trực tiếp: **DOCX** (thanh Ribbon, phân trang khổ giấy, bình luận lề, bảng biểu gộp/tách ô), **XLSX** (thanh công thức, bộ hàm nâng cao như `VLOOKUP`/`SUMIF`/`IFERROR`, định dạng có điều kiện, biểu đồ gắn vùng dữ liệu), **PPTX** (trình sửa slide đa lớp dạng Ribbon, hiệu ứng chuyển trang, trình chiếu toàn màn hình), cùng **Markdown, Biểu đồ SVG/PNG, Bảng trắng, Thiết kế nhiều lớp, HTML/React, Mermaid, LaTeX**.
  - Dùng `/export <yêu cầu>` để xuất bản mới nhất thành tệp tải về (`.xlsx`, `.docx`, `.pptx`, `.png`, `.svg`...).
  - Tự động rà soát lỗi trình bày/công thức qua **Office QA Banner**, bấm **Lưu** (`Ctrl+S` / `⌘+S`) để tạo phiên bản mới và mở **Diff** để đối chiếu thay đổi giữa các phiên bản.
  - Xem hướng dẫn chi tiết từng loại artifact tại [docs/artifact-studio.vi.md](docs/artifact-studio.vi.md).
- **Plugin AI & MCP**:
  - Vào **Chat AI → Tùy chỉnh Chat AI → Plugin AI** (hoặc **Cài đặt → Công cụ & Quyền**) để cài plugin từ mẫu JSON, tạo lệnh slash tùy chỉnh (`/<id>-<slug>`), kỹ năng chuyên môn hoặc kết nối công cụ từ máy chủ **MCP**.
  - Xem hướng dẫn chi tiết tại [docs/chat-plugins.vi.md](docs/chat-plugins.vi.md).

### 3.6. Kho Ghi chú & Canvas (`/notes`)

Mở **Ghi chú (`/notes`)** để quản lý toàn bộ tri thức cá nhân:

- **Tìm kiếm nâng cao**: Kết hợp tìm kiếm toàn văn FTS5 (không phân biệt hoa thường và dấu tiếng Việt) với các bộ lọc như `tag:#ai`, `path:"Dự án/Tuần 1"`, `task:open`, `property:status="Đang làm"`, `link:"Đồ thị"`, `is:pinned`, `is:daily`, `is:linked`.
- **Liên kết & Nhúng theo đoạn**: Thêm mã `^ma-doan` ở cuối đoạn văn, sau đó liên kết bằng `[[Tên ghi chú#^ma-doan|Nhãn]]` hoặc nhúng nội dung bằng `![[Tên ghi chú#^ma-doan]]`.
- **Canvas trực quan**: Chuyển trực tiếp kết quả tìm kiếm thành sơ đồ **Canvas** hiển thị các thẻ ghi chú và mũi tên liên kết. Hỗ trợ nhập/xuất tệp `.drawio` / `.xml` và sao lưu `.canvas`.
- Xem hướng dẫn chi tiết tại [docs/notes-canvas.vi.md](docs/notes-canvas.vi.md).

### 3.7. Ôn tập Flashcards FSRS (`/flashcards`)

Vào **Flashcards (`/flashcards`)** để quản lý bộ thẻ theo tài liệu/chủ đề và bấm ôn tập (`/flashcards/review`). Mỗi lần chấm mức độ nhớ (Again / Hard / Good / Easy), thuật toán **FSRS** tự tính toán ngày ôn tiếp theo tối ưu cho trí nhớ dài hạn.

### 3.8. Tiện ích mở rộng Web Clipper

Lưu nhanh bài viết web, bài báo arXiv, bài giảng YouTube hoặc đoạn văn bản bôi đen từ trình duyệt vào PageWise cục bộ:

1. Mở `chrome://extensions` (Chrome/Brave) hoặc `edge://extensions` (Edge).
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển).
3. Chọn **Load unpacked** (Tải tiện ích đã giải nén) và trỏ vào thư mục `extensions/pagewise-clipper` trong dự án.
4. Trong `/settings?tab=diagnostics`, tạo token trong mục **Web Clipper**. Nếu giới hạn origin, thêm `chrome-extension://<extension-id>`. Khi chưa lưu cấu hình riêng, PageWise dùng `PAGEWISE_CLIPPER_TOKEN` và `PAGEWISE_CLIPPER_ORIGINS`.
5. Lưu URL máy chủ và token trong popup tiện ích. Bôi đen văn bản trên trang web, bấm chuột phải và chọn lưu vào PageWise.

---

## 4. Hướng dẫn cập nhật phiên bản mới từ GitHub

Khi PageWise có chức năng mới hoặc bản vá lỗi được đẩy lên GitHub, hãy làm theo đúng quy trình sau để cập nhật an toàn mà **không mất dữ liệu**.

### 4.1. Chuẩn bị trước khi cập nhật

1. **Dừng PageWise đang chạy**: Vào cửa sổ Terminal / Command Prompt / PowerShell đang chạy PageWise và nhấn `Ctrl + C` để tắt hẳn máy chủ.
2. **Sao lưu toàn bộ thư mục `data/`**: Sao chép toàn bộ thư mục `data/` (gồm `pagewise.db`, `.secret`, `uploads/`, tài nguyên ghi chú, audio khóa học...) ra một nơi an toàn **nằm ngoài thư mục repo** (ví dụ `D:\Backups\pagewise-data-2026-12-23`).

### 4.2. Cách 1: Cập nhật bằng Git (`git pull`) — Khuyên dùng

Nếu bạn đã cài đặt PageWise bằng lệnh `git clone`:

1. Mở Terminal / PowerShell tại thư mục chứa mã nguồn `PageWise`.
2. Kéo mã nguồn mới nhất từ GitHub về máy:

```bash
git pull origin main
```

3. Khởi động lại PageWise như bình thường:
   - **Windows**: chạy `start.bat` (hoặc `npm start`)
   - **macOS / Linux**: chạy `./start.sh` hoặc `start.command` (hoặc `npm start`)

**Điều gì sẽ tự động diễn ra sau khi bạn `git pull`?**
- Nếu phiên bản mới có thay đổi thư viện (`package-lock.json`), phiên bản Node hoặc hệ điều hành, trình khởi chạy sẽ **tự động chạy lại `npm ci`**.
- Nếu mã nguồn (`src/`, `public/`, `drizzle/`, cấu hình) thay đổi, trình khởi chạy sẽ **tự động build lại bản production** trước khi mở máy chủ.
- Nếu phiên bản mới có thay đổi cấu trúc cơ sở dữ liệu, Drizzle sẽ **tự động chạy migration an toàn** lên `data/pagewise.db` và giữ nguyên toàn bộ dữ liệu cũ của bạn.

> **Xử lý khi `git pull` báo lỗi do bạn lỡ chỉnh sửa file mã nguồn cục bộ:**
> - Kiểm tra file bị thay đổi: `git status`
> - Nếu muốn cất tạm thay đổi cục bộ rồi cập nhật:
>   ```bash
>   git stash
>   git pull origin main
>   ```
> - *(Tuyệt đối không dùng các lệnh xóa toàn bộ file không được theo dõi như `git clean -fdx` vì có thể xóa nhầm thư mục `data/` của bạn!)*

> **Ép build lại từ đầu (khi cần thiết):**
> ```bash
> npm start -- --rebuild
> ```
> *(Hoặc trên Windows: `.\start.bat --rebuild`; trên macOS/Linux: `./start.sh --rebuild`)*

### 4.3. Cách 2: Cập nhật bằng file ZIP từ GitHub

Nếu trước đây bạn tải PageWise bằng **Download ZIP** (không dùng Git):

1. Tắt PageWise đang chạy (`Ctrl + C`).
2. Vào GitHub → **Code** → **Download ZIP** để tải bản mới nhất, sau đó giải nén vào một thư mục mới (ví dụ `C:\pagewise-new`).
3. Sao chép **toàn bộ thư mục `data/`** từ thư mục PageWise cũ dán vào thư mục mới `C:\pagewise-new\data\`.
   - *(Tùy chọn)* Bạn cũng có thể sao chép thư mục `.pagewise/` sang thư mục mới nếu muốn giữ lại bản Node 24 LTS portable đã tải trước đó.
4. Chạy `start.bat` (Windows) hoặc `./start.sh` (macOS/Linux) trong thư mục mới để cài đặt, build và tự động nâng cấp cơ sở dữ liệu.
5. Mở trình duyệt kiểm tra đầy đủ thư viện, ghi chú, flashcards và cài đặt. Khi mọi thứ đã ổn định, bạn mới xóa thư mục cũ.

> **Mẹo**: Nếu bạn dùng thư mục dữ liệu cố định nằm ngoài repo bằng biến môi trường `PAGEWISE_DATA_DIR`, bạn không cần copy lại `data/` mỗi lần cập nhật ZIP — chỉ cần chạy bản mới với cùng `PAGEWISE_DATA_DIR`.

### 4.4. Lưu ý nâng cấp từ phiên bản cũ hơn

- **Dữ liệu ở `data/workspaces/<id>/`**: Các phiên bản cục bộ cũ có thể lưu thư viện trong `data/workspaces/<id>/`. Nếu chỉ có đúng 1 thư mục con tại đó và chưa có `data/pagewise.db` ở thư mục gốc, trình khởi chạy sẽ tự động tái sử dụng tại chỗ. Nếu có nhiều thư mục cũ, terminal sẽ liệt kê danh sách — bạn chỉ cần tắt server, đặt biến `PAGEWISE_DATA_DIR` trỏ vào thư mục mong muốn rồi khởi động lại.
- **Thay đổi tương thích**: Phiên bản hiện tại đã loại bỏ các trang tài khoản, `/api/auth/*`, snapshot PostgreSQL và endpoint đám mây `/api/documents/parts`. Các thư mục cũ và tệp `accounts.db` (nếu có) vẫn được giữ nguyên trên đĩa nhưng không còn được sử dụng.

### 4.5. Quy trình đẩy bản cập nhật mới lên GitHub (dành cho nhà phát triển)

Nếu bạn tự phát triển thêm chức năng cho PageWise và muốn cập nhật lên GitHub để các máy khác có thể `git pull`:

1. Nếu có sửa schema cơ sở dữ liệu trong `src/db/schema/*.ts`, tạo file migration mới (không tự sửa `CREATE TABLE` thủ công):
   ```bash
   npm run db:generate
   ```
2. Chạy đánh giá nhanh sau khi sửa mã (gồm TypeScript, ESLint, unit tests, RAG/Office QA offline và micro-benchmarks):
   ```bash
   npm run eval:quick
   ```
3. Chạy đánh giá tiêu chuẩn khi sửa route, giao diện, cấu hình Next.js, migration hoặc thêm tính năng mới (gồm `build`, `smoke:local`, `test:e2e`, `test:ui` và kiểm tra WCAG `axe-core`):
   ```bash
   npm run eval:standard
   ```
4. Đảm bảo không commit thư mục `data/` hay khóa bí mật (`git status`), sau đó commit và đẩy lên GitHub:
   ```bash
   git add .
   git commit -m "feat: mô tả ngắn gọn tính năng mới"
   git push origin main
   ```

---

## 5. Sao lưu & Di chuyển dữ liệu sang máy khác

Trong **Cài đặt → Chẩn đoán**, tải ZIP khi máy chủ đang chạy. ZIP chứa bản chụp SQLite và tệp trong `uploads/`, `note-assets/`, `course-audio/`. Giới hạn 10.000 mục, 256 MiB khi giải nén và dưới 64 MiB khi nén. Nếu vượt giới hạn hoặc cần giữ thư mục bổ sung, dùng cách sao chép toàn bộ bên dưới.

Mặc định ZIP bỏ qua `.secret`. Khi chuyển máy, giữ khóa riêng hoặc chọn kèm khóa và cất ZIP ở nơi bảo mật. Nếu dùng `PAGEWISE_SECRET`, cần đặt lại cùng giá trị trên máy đích. Không chia sẻ ZIP chứa khóa.

Để khôi phục, ngừng chỉnh sửa trên các thiết bị, chọn ZIP đáng tin cậy, kiểm tra ngày, số tệp và trạng thái khóa rồi xác nhận. Dữ liệu bị thay thế được giữ tại `data/.restore-safety-…/`. ZIP không chứa khóa sẽ giữ khóa hiện tại. Nếu mất khóa gốc, cần nhập lại thông tin đăng nhập đã mã hóa.

Toàn bộ dữ liệu cá nhân của PageWise nằm trong thư mục `data/` (hoặc thư mục do `PAGEWISE_DATA_DIR` chỉ định), bao gồm:

- `pagewise.db` (cơ sở dữ liệu SQLite chứa tài liệu, ghi chú, flashcards, chat, khóa học, cài đặt)
- `.secret` (khóa dùng để giải mã API key đã lưu — **bắt buộc phải sao lưu cùng `pagewise.db`**)
- Các thư mục tệp tải lên, ảnh ghi chú, âm thanh khóa học và plugin đã cài.

**Sao chép toàn bộ sang máy mới**
1. Dừng PageWise trên máy cũ và nén toàn bộ thư mục `data/`.
2. Cài PageWise trên máy mới (bằng `git clone` hoặc ZIP).
3. Giải nén thư mục `data/` vào thư mục dự án trên máy mới (nếu bạn tự đặt `PAGEWISE_SECRET` trước đó, hãy dùng lại đúng giá trị đó).
4. Khởi chạy `start.bat` / `./start.sh` / `npm start`.

**Cách chỉ định thư mục dữ liệu tùy chọn:**

- **Windows (PowerShell)**:
  ```powershell
  $env:PAGEWISE_DATA_DIR = "D:\PageWiseData"
  npm start
  ```
- **macOS / Linux (Bash/Zsh)**:
  ```bash
  PAGEWISE_DATA_DIR="$HOME/PageWiseData" npm start
  ```

---

## 6. Biến môi trường & Truy cập mạng LAN

Trên điện thoại hoặc máy tính bảng, mở PageWise rồi chọn **Thêm vào màn hình chính** nếu trình duyệt hỗ trợ. Lối tắt mở trang ôn thẻ. Máy chủ PageWise phải đang chạy. Ưu tiên HTTPS khi dùng LAN để bảo vệ thông tin đăng nhập và hỗ trợ cài ứng dụng web.

| Biến môi trường | Mặc định | Mô tả |
| :--- | :--- | :--- |
| `PAGEWISE_DATA_DIR` | `./data` | Thư mục lưu `pagewise.db`, `.secret` và các tệp đã tải lên |
| `PAGEWISE_SECRET` | Tự sinh tại `<dataDir>/.secret` | Khóa mã hóa cố định (tối thiểu 32 ký tự) cho API key nhà cung cấp AI |
| `PAGEWISE_HOST` | `127.0.0.1` | Địa chỉ lắng nghe của máy chủ (`0.0.0.0` để chia sẻ trong mạng LAN) |
| `PORT` | `3000` | Cổng HTTP của máy chủ |
| `PAGEWISE_BASIC_AUTH_USER` | _(không đặt)_ | Tên đăng nhập HTTP Basic Auth (bắt buộc khi mở truy cập LAN) |
| `PAGEWISE_BASIC_AUTH_PASS` | _(không đặt)_ | Mật khẩu HTTP Basic Auth (đi kèm `PAGEWISE_BASIC_AUTH_USER`) |
| `PAGEWISE_CLIPPER_ORIGINS` | _(rỗng)_ | Danh sách CORS origin (phân tách bằng dấu phẩy) cho `/api/clipper`, ví dụ `chrome-extension://<extension-id>` |
| `PAGEWISE_CLIPPER_TOKEN` | _(không đặt)_ | Token bảo mật gửi trong header `X-PageWise-Clipper-Token` cho Web Clipper |
| `PAGEWISE_CHROMIUM_PATH` | _(tự dò)_ | Đường dẫn tới tệp thực thi Chromium/Edge cục bộ cho tính năng đọc web JS |
| `PAGEWISE_URL_RENDER` | `1` | Đặt `0` để tắt render trang web bằng trình duyệt headless |
| `PAGEWISE_USE_PORTABLE_NODE` | `0` | Đặt `1` để ép bộ khởi chạy dùng Node 24 LTS portable trong `.pagewise/runtime/` |
| `PAGEWISE_BUILD_CPUS` | _(tự chỉnh)_ | Giới hạn số luồng CPU khi build (đặt `1` nếu máy ít RAM) |
| `TZ` | Múi giờ hệ thống | Múi giờ IANA để tính ranh giới ngày học và xuất dữ liệu (ví dụ `Asia/Ho_Chi_Minh`) |

> **Cảnh báo bảo mật**: Giữ nguyên địa chỉ mặc định `127.0.0.1` khi dùng cá nhân. Bất kỳ ai kết nối được tới máy chủ không bảo vệ đều có thể đọc và sửa toàn bộ thư viện. Khi mở trong mạng LAN tin cậy (`PAGEWISE_HOST=0.0.0.0`), luôn cấu hình cả `PAGEWISE_BASIC_AUTH_USER` và `PAGEWISE_BASIC_AUTH_PASS`. Không mở trực tiếp máy chủ cục bộ này ra Internet công cộng.

---

## 7. Khắc phục sự cố (`npm run doctor`)

Nếu gặp lỗi khi cài đặt, cập nhật hoặc khởi chạy trên máy mới, hãy chạy công cụ chẩn đoán tích hợp:

```bash
npm run doctor
npm run doctor -- --fix
```

`doctor` sẽ tự kiểm tra phiên bản Node.js LTS, npm, đường dẫn dự án, thư viện khóa, module native `better-sqlite3`, `sqlite-vec`, đồng bộ PDF worker, quyền ghi thư mục dữ liệu, cấu hình RAM/build và trình duyệt headless.

**Các lỗi thường gặp và cách xử lý:**

- **Lỗi native addon / `better-sqlite3` / `node-gyp`**: Thường do máy đang dùng bản Node.js số lẻ (như v23, v25) không có binary biên dịch sẵn. Hãy chạy bằng `start.bat` / `./start.sh` (hoặc đặt `PAGEWISE_USE_PORTABLE_NODE=1`) để dùng Node 24 LTS portable.
- **Hết bộ nhớ (Out of Memory) trong lần build đầu tiên**: PageWise tự điều chỉnh bộ nhớ theo máy; nếu máy ít RAM, hãy ép build đơn luồng:
  - PowerShell: `$env:PAGEWISE_BUILD_CPUS="1"; npm start -- --rebuild`
  - Bash/Zsh: `PAGEWISE_BUILD_CPUS=1 npm start -- --rebuild`
- **Lỗi khóa tệp hoặc đường dẫn quá dài trên Windows**: Đặt thư mục dự án ở đường dẫn ngắn không dấu, không ký tự đặc biệt (ví dụ `C:\pagewise`) và đóng các cửa sổ terminal/editor đang giữ `node_modules` trước khi thử lại.
- **Lỗi hiển thị hoặc lỗi lạ sau khi cập nhật từ GitHub**: Dừng server, chạy `npm run doctor -- --fix` rồi khởi động lại với `npm start -- --rebuild`.

---

## 8. Các lệnh phát triển & Tài liệu chuyên sâu

### Các lệnh npm thông dụng

```bash
npm start              # Trình chạy thông minh: tự build khi mã đổi, khởi động tức thì khi không đổi
npm start -- --open    # Như trên và tự động mở trình duyệt
npm start -- --rebuild # Ép build lại bản production trước khi khởi chạy
npm run dev            # Chạy máy chủ phát triển Next.js (tách biệt trong .next-dev)
npm run dev:webpack    # Chạy máy chủ phát triển dự phòng bằng Webpack
npm run build          # Tạo bản build production
npm run typecheck      # Kiểm tra kiểu TypeScript (tsc --noEmit)
npm run lint           # Kiểm tra quy tắc mã nguồn ESLint
npm test               # Chạy bộ kiểm thử Vitest
npm run check          # Chạy gộp typecheck + lint + test
npm run eval:quick     # Đánh giá nhanh 5 trụ cột (typecheck, lint, test, AI/Office QA offline, micro-bench)
npm run eval:standard  # Đánh giá chuẩn (eval:quick + build, smoke:local, test:e2e, test:ui, WCAG axe-core)
npm run eval:deep      # Đánh giá chuyên sâu (eval:standard + Live LLM evals & smoke:office)
npm run eval:compare   # So sánh kết quả chạy gần nhất với evals/baseline.json
npm run doctor         # Chẩn đoán môi trường & module native (--fix để tự sửa)
npm run browser:install # Cài đặt Chromium headless shell cho nhập web JS & YouTube
npm run db:generate    # Tạo file Drizzle SQLite migration vào ./drizzle
npm run db:studio      # Mở Drizzle Studio để xem cơ sở dữ liệu
npm run smoke:local    # Kiểm tra nhanh các luồng cục bộ sau khi build
npm run smoke:office   # Kiểm tra xuất/nhập tệp Office trong Artifact Studio
npm run test:e2e       # Kiểm tra luồng người dùng E2E với Playwright trên dữ liệu tạm
npm run test:ui        # Kiểm tra hồi quy giao diện responsive trên nhiều kích thước màn hình
npm run test:clipper   # Kiểm tra tiện ích MV3 bằng hồ sơ trình duyệt tạm
npm run scaffold:feature -- <name> # Tạo khung feature mới kèm eval stub theo chuẩn Feature-First
```

### Tài liệu chuyên sâu trong kho mã nguồn

- [AGENTS.md](./AGENTS.md) — Kiến trúc dự án, quy ước Feature-First, quy tắc migration và hướng dẫn cộng tác.
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Kiến trúc tổng thể và hệ thống plugin sockets (`src/core/`).
- [docs/EVAL_SYSTEM.md](./docs/EVAL_SYSTEM.md) — Hệ thống đánh giá chất lượng 5 trụ cột (`evals/`), ngưỡng kiểm soát và baseline.
- [docs/artifact-studio.vi.md](./docs/artifact-studio.vi.md) — Hướng dẫn chi tiết sử dụng Artifact Studio và chỉnh sửa tệp Office.
- [docs/notes-canvas.vi.md](./docs/notes-canvas.vi.md) — Hướng dẫn tìm kiếm nâng cao, liên kết đoạn và sơ đồ Canvas trong Ghi chú.
- [docs/chat-plugins.vi.md](./docs/chat-plugins.vi.md) — Hướng dẫn tạo và cài đặt Plugin cho AI Chat.
- [extensions/pagewise-clipper/README.md](./extensions/pagewise-clipper/README.md) — Hướng dẫn cài đặt tiện ích mở rộng Web Clipper.
