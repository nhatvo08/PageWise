<div align="center">
  <img src="public/pagewise-192.png" alt="PageWise Logo" width="76" />
  <h1>PageWise</h1>
  <p><strong>Biến mọi trang sách thành tri thức sống cùng gia sư AI</strong></p>
  <p>
    Không gian đọc sâu đa định dạng, ghi chú liên kết kiểu Canvas, Artifact Studio chuẩn Office và ôn tập ngắt quãng FSRS — chạy hoàn toàn riêng tư trên máy tính của bạn (<strong>Local-First</strong>).
  </p>

  <p>
    <a href="https://pagewiselandingpage.vercel.app"><strong>🌐 Trang giới thiệu chính thức</strong></a> ·
    <a href="#2-cài-đặt-và-khởi-chạy-trong-2-phút"><strong>🚀 Cài đặt trong 2 phút</strong></a> ·
    <a href="#4-hướng-dẫn-sử-dụng-từng-tính-năng"><strong>📖 Hướng dẫn sử dụng</strong></a> ·
    <a href="#5-cập-nhật-phiên-bản-mới-từ-github"><strong>🔄 Cập nhật</strong></a> ·
    <a href="#7-câu-hỏi-thường-gặp"><strong>❓ FAQ</strong></a>
  </p>

  <p>
    <code>Local-First</code> ·
    <code>PDF · EPUB · PPTX · DOCX · Markdown · Web · YouTube</code> ·
    <code>Hybrid RAG (FTS5 + Vector)</code> ·
    <code>FSRS</code> ·
    <code>Artifact Studio</code> ·
    <code>Song ngữ VI / EN</code>
  </p>
</div>

---

> [!IMPORTANT]
> **100% riêng tư & dễ bắt đầu**: Mọi tài liệu, ghi chú, thẻ nhớ, lịch sử trò chuyện và khóa API (được mã hóa) đều lưu trong thư mục `data/` trên chính máy tính của bạn. **Không cần tạo tài khoản**, không tải dữ liệu lên máy chủ ngoài, và **không bắt buộc có API Key** để đọc tài liệu, ghi chú hay ôn thẻ nhớ.
>
> Xem bản giới thiệu trực quan kèm mô phỏng tương tác tại: **[https://pagewiselandingpage.vercel.app](https://pagewiselandingpage.vercel.app)**

---

## Mục lục

1. [PageWise là gì?](#1-pagewise-là-gì)
2. [Cài đặt và khởi chạy trong 2 phút](#2-cài-đặt-và-khởi-chạy-trong-2-phút)
3. [Làm quen trong 5 phút đầu tiên](#3-làm-quen-trong-5-phút-đầu-tiên)
4. [Hướng dẫn sử dụng từng tính năng](#4-hướng-dẫn-sử-dụng-từng-tính-năng)
   - [4.1. Tổng quan và kế hoạch học hằng ngày](#41-tổng-quan-và-kế-hoạch-học-hằng-ngày)
   - [4.2. Cài đặt nhà cung cấp AI và giao diện](#42-cài-đặt-nhà-cung-cấp-ai-và-giao-diện)
   - [4.3. Thư viện tài liệu, trang web và YouTube](#43-thư-viện-tài-liệu-trang-web-và-youtube)
   - [4.4. Trình đọc sâu và Studio học tập](#44-trình-đọc-sâu-và-studio-học-tập)
   - [4.5. Môn học và AI hỏi đáp đa nguồn](#45-môn-học-và-ai-hỏi-đáp-đa-nguồn)
   - [4.6. AI Chat, Artifact Studio và Plugin AI](#46-ai-chat-artifact-studio-và-plugin-ai)
   - [4.7. Kho Ghi chú và sơ đồ Canvas](#47-kho-ghi-chú-và-sơ-đồ-canvas)
   - [4.8. Ôn tập Thẻ nhớ FSRS](#48-ôn-tập-thẻ-nhớ-fsrs)
   - [4.9. Tiện ích mở rộng Web Clipper](#49-tiện-ích-mở-rộng-web-clipper)
5. [Cập nhật phiên bản mới từ GitHub](#5-cập-nhật-phiên-bản-mới-từ-github)
6. [Sao lưu và chuyển dữ liệu sang máy khác](#6-sao-lưu-và-chuyển-dữ-liệu-sang-máy-khác)
7. [Câu hỏi thường gặp](#7-câu-hỏi-thường-gặp)
8. [Khắc phục sự cố thường gặp](#8-khắc-phục-sự-cố-thường-gặp)
9. [Tùy chỉnh nâng cao và mạng LAN](#9-tùy-chỉnh-nâng-cao-và-mạng-lan)
10. [Dành cho nhà phát triển](#10-dành-cho-nhà-phát-triển)
11. [Giấy phép, Quyền riêng tư & Chính sách](#11-giấy-phép-quyền-riêng-tư--chính-sách)

---

## 1. PageWise là gì?

Thay vì phải mở cùng lúc 5–6 ứng dụng rời rạc (trình đọc PDF, ứng dụng ghi chú, Anki, Word/Excel/PowerPoint và cửa sổ Chat AI không nắm rõ tài liệu), **PageWise** gom toàn bộ vòng lặp học tập chủ động vào **một không gian tĩnh tại duy nhất**:

| Bước | Bạn làm gì trong PageWise? | Công cụ hỗ trợ |
| :--- | :--- | :--- |
| **1. Nạp học liệu** | Tải sách, slide, bài báo web hoặc dán link video YouTube | PDF, EPUB, PPTX, DOCX, Markdown, Web/JS, YouTube, Web Clipper |
| **2. Đọc sâu & Hỏi AI** | Đọc tài liệu cạnh gia sư AI có trích dẫn chính xác từng đoạn | 4 chế độ gia sư (Standard / Socratic / Intuitive / Exam), Hybrid RAG, đối chiếu đa nguồn |
| **3. Tổng hợp & Sáng tạo** | Biến ý hiểu thành ghi chú liên kết, sơ đồ hoặc tệp Office | Kho Ghi chú Markdown + KaTeX + Mermaid, Canvas (`.drawio`), Artifact Studio (DOCX/XLSX/PPTX) |
| **4. Ghi nhớ bền vững** | Ôn tập thông minh mỗi ngày để không quên kiến thức | Thẻ nhớ FSRS (`ts-fsrs`), Quiz Bloom, Đề thi thử, Study Coach, Kế hoạch 5–30 phút/ngày |

### Bản đồ nhanh các khu vực trong ứng dụng

| Mục trên thanh điều hướng | Đường dẫn | Dùng khi bạn muốn... |
| :--- | :--- | :--- |
| **Tổng quan** | `/` | Bắt đầu phiên học 5–30 phút hôm nay, xem chuỗi ngày học, điểm yếu và lịch thi |
| **Thư viện** | `/library` | Quản lý và thêm sách, tài liệu, bài viết web hoặc video YouTube |
| **Môn học** | `/courses` | Gom nhiều tài liệu cùng chủ đề để hỏi đáp xuyên sách, tạo đề thi tổng hợp và đồ thị tri thức |
| **AI Chat** | `/chat` | Trò chuyện độc lập với AI, dùng **Artifact Studio** soạn DOCX/XLSX/PPTX và chạy **Plugin AI / MCP** |
| **Ghi chú** | `/notes` | Quản lý kho ghi chú cá nhân, tìm kiếm nâng cao, liên kết đoạn và vẽ sơ đồ **Canvas** |
| **Thẻ nhớ** | `/flashcards` | Quản lý bộ thẻ Hỏi–Đáp / Điền khuyết và ôn tập theo lịch thuật toán FSRS |
| **Cài đặt** | `/settings` | Kết nối nhà cung cấp AI (Gemini, OpenAI, Anthropic, Ollama...), sao lưu ZIP, cấu hình Web Clipper |

> [!TIP]
> Nhấn **`Ctrl + K`** (Windows/Linux) hoặc **`⌘ + K`** (macOS) ở bất kỳ đâu để mở thanh **Tìm nhanh** — nhảy ngay tới tài liệu, môn học, ghi chú, lệnh tạo nhanh hoặc đổi giao diện Sáng / Tối / Sepia.

---

## 2. Cài đặt và khởi chạy trong 2 phút

> [!NOTE]
> Trang web [pagewiselandingpage.vercel.app](https://pagewiselandingpage.vercel.app) là trang giới thiệu trực tuyến. Còn ứng dụng PageWise đầy đủ chạy **trực tiếp trên máy tính cá nhân của bạn** (có sẵn cơ sở dữ liệu SQLite cục bộ), nên dữ liệu hoàn toàn thuộc quyền kiểm soát của bạn.

### Bước 1: Tải mã nguồn PageWise về máy

Chọn **1 trong 2 cách** sau:

#### Cách A — Dùng Git (Khuyên dùng vì về sau cập nhật chỉ cần 1 dòng lệnh)

Mở Terminal / PowerShell và chạy:

```bash
git clone https://github.com/nhatvo08/PageWise.git
cd PageWise
```

#### Cách B — Tải file ZIP (Không cần cài Git)

1. Vào trang GitHub dự án: [github.com/nhatvo08/PageWise](https://github.com/nhatvo08/PageWise)
2. Nhấn nút **Code** → chọn **Download ZIP**.
3. Giải nén vào một thư mục ngắn, không dấu và không có ký tự đặc biệt (ví dụ `C:\PageWise` trên Windows hoặc `~/PageWise` trên macOS/Linux).

### Bước 2: Khởi chạy bằng 1 chạm

Bạn **không cần cài đặt Node.js trước**. Nếu máy chưa có Node.js 24 LTS (hoặc đang cài bản không tương thích), bộ khởi chạy sẽ **tự động tải bản Node 24 LTS portable** (có kiểm tra mã băm SHA-256) vào thư mục `.pagewise/` rồi tự cài đặt và mở trình duyệt cho bạn.

| Hệ điều hành | Cách khởi chạy khuyên dùng |
| :--- | :--- |
| **Windows** | Nhấp đúp tệp **`start.bat`** trong thư mục dự án *(hoặc chạy `.\start.bat` trong PowerShell/CMD)* |
| **macOS** | Nhấp đúp tệp **`start.command`** *(hoặc chạy `./start.sh` trong Terminal)* |
| **Linux** | Mở Terminal tại thư mục dự án và chạy: `chmod +x start.sh && ./start.sh` |
| **Đã cài Node 24 LTS** | Chạy trực tiếp `npm start -- --open` |

Sau khi khởi chạy xong, trình duyệt sẽ tự mở tại **[http://localhost:3000](http://localhost:3000)**.

### Những điều cần biết khi chạy PageWise

- **Lần khởi chạy đầu tiên (~1–2 phút)**: Cần kết nối Internet để tải thư viện và đóng gói bản chạy production. Hãy để cửa sổ đen (Terminal) chạy cho tới khi thấy địa chỉ `http://localhost:3000`.
- **Từ lần thứ hai trở đi**: Khởi động rất nhanh vì tái sử dụng bản build sẵn có, có thể dùng ngoại tuyến hoàn toàn (trừ khi bạn gọi AI đám mây).
- **Tự động đổi cổng**: Nếu cổng `3000` đang bận, PageWise tự chọn cổng trống trong khoảng `3001`–`3020` và in đường dẫn chính xác ra cửa sổ Terminal.
- **Cách tắt PageWise**: Quay lại cửa sổ Terminal đang chạy PageWise và nhấn **`Ctrl + C`**. *(Không đóng đột ngột khi đang sao lưu hoặc nhập tài liệu lớn.)*

---

## 3. Làm quen trong 5 phút đầu tiên

Vừa mở [http://localhost:3000](http://localhost:3000) xong? Làm theo 5 bước nhỏ dưới đây để trải nghiệm trọn vẹn PageWise ngay lập tức:

1. **Chọn ngôn ngữ & giao diện đọc**: Trên thanh điều hướng, chọn **Tiếng Việt / EN** và chủ đề **Sáng**, **Sepia** (dịu mắt khi đọc lâu) hoặc **Tối**.
2. **Kết nối AI *(tùy chọn)***: Vào **Cài đặt (`/settings`)** → thêm API key của **Google Gemini**, **OpenAI**, **Anthropic**, hoặc kết nối **Ollama / LM Studio** miễn phí trên máy. *(Bạn có thể bỏ qua bước này nếu chỉ muốn đọc tài liệu, ghi chú và tự tạo thẻ nhớ.)*
3. **Thêm tài liệu đầu tiên**: Vào **Thư viện (`/library`)** → nhấn **Thêm tài liệu** → kéo thả một file PDF, Word, PowerPoint, EPUB hoặc dán link một bài viết / video YouTube.
4. **Đọc thử và hỏi AI**: Nhấp mở tài liệu vừa thêm. Ở khung bên trái, thử **bôi đen một đoạn khó hiểu** rồi hỏi AI hoặc lưu làm ghi chú. Ở khung bên phải (**Study Studio**), thử tạo nhanh vài **Thẻ nhớ** hoặc một bài **Quiz**.
5. **Tạo thói quen hằng ngày**: Quay về trang **Tổng quan (`/`)**, chọn quỹ thời gian bạn có (**5, 10, 20 hoặc 30 phút**) ở mục **Học tiếp hôm nay** và nhấn **Bắt đầu phiên học**.

---

## 4. Hướng dẫn sử dụng từng tính năng

### 4.1. Tổng quan và kế hoạch học hằng ngày

Trang **Tổng quan (`/`)** đóng vai trò bảng điều khiển học tập mỗi ngày để bạn mở máy lên là biết ngay nên làm gì tiếp theo:

- **Học tiếp hôm nay**: Chọn thời lượng **5, 10, 20 hoặc 30 phút**. PageWise tự ghép một chuỗi bước học vừa vặn (ôn thẻ đến hạn → luyện điểm yếu → đọc tiếp chương đang dở → tự giải thích bằng ghi chú). Mỗi bước có nút mở thẳng tới đúng vị trí cần học.
- **Mục tiêu & Chuỗi ngày học**: Chỉnh số phút mục tiêu mỗi ngày (5–480 phút), theo dõi tỷ lệ nhớ 7 ngày và biểu đồ **Heatmap 12 tuần**.
- **Điểm yếu cần ôn**: Tự động tổng hợp các phần bạn hay làm sai ở Quiz, Thẻ nhớ hoặc kiểm tra Feynman để ưu tiên ôn lại.
- **Môn học & Kỳ thi**: Hiển thị số ngày đếm ngược tới kỳ thi của từng môn học và các ghi chú gần đây.

---

### 4.2. Cài đặt nhà cung cấp AI và giao diện

Mở **Cài đặt (`/settings`)** để thiết lập AI theo đúng nhu cầu và ngân sách của bạn:

1. **Thêm nhà cung cấp AI**:
   - **Đám mây**: **Google Gemini** *(khuyên dùng nếu bạn muốn học cả video YouTube bằng Vision)*, **OpenAI**, **Anthropic**.
   - **Local AI (miễn phí, chạy ngoại tuyến 100%)**: **Ollama** hoặc **LM Studio**. Trong biểu mẫu cấu hình, hãy nhấn nút **Áp dụng cấu hình tối ưu cho Local AI** (tự tối ưu ngữ cảnh 8.192 token, thời gian chờ ≥ 180 giây và chế độ sửa JSON chặt chẽ), sau đó chọn model bạn đã tải sẵn trên máy *(PageWise không tự tải model thay bạn)*.
   - **OpenAI-Compatible**: Hỗ trợ cả chuẩn Chat Completions lẫn Responses API, tự thích ứng với các API gateway / proxy yêu cầu streaming hoặc giới hạn tham số.
2. **Chọn model theo từng tác vụ**:
   - Bạn có thể chọn model riêng cho **Chat**, **Vision (đọc ảnh & video)** và **Embedding** *(gợi ý local: `nomic-embed-text` hoặc `bge-m3` để bật tìm kiếm ngữ nghĩa Hybrid RAG)*.
   - Hỗ trợ ghi đè cấu hình ở 3 phạm vi: **Toàn cục → Môn học → Tài liệu**, cài đặt **Chuỗi dự phòng (Fallback)** khi một nhà cung cấp bị lỗi, và tùy chỉnh **Thời gian chờ** (hoặc bật *Không giới hạn* cho tác vụ phân tích dài).
3. **Chẩn đoán, Sao lưu & Web Clipper**: Mở tab **Chẩn đoán** (`/settings?tab=diagnostics`) để tải/khôi phục bản sao lưu `.zip` và tạo token cho tiện ích trình duyệt Web Clipper.

> [!NOTE]
> Khóa API của bạn được mã hóa trên ổ cứng bằng tệp khóa `data/.secret` và không bao giờ hiển thị dạng văn bản thuần trong cơ sở dữ liệu.

---

### 4.3. Thư viện tài liệu, trang web và YouTube

Vào **Thư viện (`/library`)** → nhấn **Thêm tài liệu**. PageWise hỗ trợ 3 nguồn nhập liệu chính:

#### A. Tải tệp từ máy tính

Kéo thả hoặc chọn các tệp: **`.pdf`**, **`.epub`**, **`.docx`**, **`.pptx`**, **`.md`**, **`.txt`**, **`.html`**.

- **Lưu ý khi đọc PowerPoint (`.pptx`)**:
  - Mặc định mở ở chế độ **Original**: hiển thị trực tiếp từng slide như bản gốc và tự co giãn vừa khung đọc.
  - Chuyển sang chế độ **Text** khi bạn muốn bôi đen văn bản, tìm kiếm trong bài hoặc nhờ AI phân tích từng hình ảnh / số liệu biểu đồ đã lập chỉ mục. Khi dùng thanh tìm kiếm, trình đọc sẽ tự chuyển sang chế độ này.

#### B. Nhập bài viết từ URL (hỗ trợ cả trang chạy JavaScript)

Dán đường dẫn bài viết vào tab **Tệp và web** (hoặc hộp thoại thêm nguồn trong Môn học) và chọn chế độ đọc:

| Chế độ | Khi nào nên dùng? |
| :--- | :--- |
| **Automatic (Tự động)** *(Mặc định)* | Tải HTML tĩnh trước; nếu thấy trang trắng hoặc đang chờ tải script, PageWise tự động mở lại bằng trình duyệt headless để lấy đủ nội dung. |
| **Run JavaScript** | Chọn khi bài viết bị thiếu một phần nội dung ở chế độ tĩnh. |
| **Static HTML only** | Chỉ đọc HTML tĩnh, nhanh và không mở trình duyệt headless. |

> [!TIP]
> **Cài trình duyệt headless (chỉ cần chạy 1 lần)** để đọc tốt các trang web chạy JavaScript và lấy phụ đề YouTube dự phòng:
> ```bash
> npm run browser:install
> ```
> - Trên **Windows**, PageWise có thể tận dụng luôn Microsoft Edge có sẵn trên máy.
> - Trên **Linux**, nếu thiếu thư viện hệ thống, chạy: `npx playwright-core install --with-deps chromium --only-shell`.
> - *Lưu ý riêng tư*: Trình duyệt headless chạy cô lập, không lưu phiên đăng nhập. Với bài viết sau tường đăng nhập hoặc CAPTCHA, hãy sao chép nội dung hợp lệ và dán trực tiếp vào Thư viện kèm URL nguồn.

#### C. Học từ video YouTube

Chọn mục **Học với video** và dán đường dẫn một video YouTube cụ thể:

| Chế độ nhập | Hoạt động như thế nào? |
| :--- | :--- |
| **Tự động · phụ đề rồi chép lời** | Ưu tiên lấy phụ đề YouTube công khai (kể cả qua bảng *Show transcript*). Nếu không có lời thoại, gửi URL công khai tới **Google Gemini Vision** đã cấu hình để chép lời *(có thể phát sinh phí API)*. Nếu chưa cấu hình Gemini, vẫn lấy mục lục chương nếu có. |
| **Phụ đề hoặc chương · không chép bằng AI** | Chỉ đọc phụ đề công khai hoặc danh sách chương — **không tốn phí AI**. |
| **Phụ đề YouTube** | Yêu cầu video có phụ đề và cho phép chọn tiếng Việt hoặc tiếng Anh. |
| **Chép lời từ âm thanh · Gemini** | Chép lời theo ngôn ngữ gốc trực tiếp bằng Gemini Vision. |
| **Dán bản chép lời hoặc chọn tệp** | Tự dán transcript có mốc thời gian từ YouTube, hoặc tải tệp `.srt`, `.vtt`, `.txt`. |
| **Gemini · Lời nói và hình ảnh** | Tạo bài học có thêm ghi chú AI về slide, công thức và hình minh họa xuất hiện trong video. |

**Mẹo học hiệu quả với video trong trình đọc**:
- Nhấp vào bất kỳ **mốc thời gian** nào để phát đúng đoạn đó, bật lặp lại một đoạn khó hoặc tạm dừng giữa các phần.
- Dùng mục **Self-check** để tự diễn đạt lại khái niệm trước khi xem đáp án, sau đó chuyển ngay sang tạo Thẻ nhớ.
- Trình nhập hỗ trợ tối đa 120 đoạn (mỗi đoạn tối đa 3 phút). Nếu bị gián đoạn giữa chừng, chỉ cần nhập lại cùng thiết lập trong cùng tab để tiếp tục từ đoạn đã xong.

---

### 4.4. Trình đọc sâu và Studio học tập

Nhấp vào một tài liệu trong Thư viện để mở không gian **chia đôi màn hình** (`/reader/[id]`):

- **Khung trái (Trình đọc tài liệu)**:
  - Mở **Mục lục (TOC)**, gắn **Đánh dấu trang (Bookmark)**, tìm kiếm theo từ khóa.
  - **Bôi đen bất kỳ cụm từ/đoạn văn nào** để: tạo ghi chú, hỏi nhanh AI, tạo thẻ nhớ, hoặc bấm **Đối chiếu tài liệu khác** để nhảy ngay tới đoạn liên quan ở tài liệu khác trong thư viện *(dùng nút Quay lại của trình duyệt để trở về chỗ cũ)*.
- **Khung phải (Study Studio)**:
  - **AI Chat Tutor**: Trả lời dựa trực tiếp trên nội dung tài liệu (Hybrid RAG) kèm trích dẫn `[[unit:N]]` — nhấp vào thẻ trích dẫn để cuộn ngay tới đúng đoạn gốc. Bạn có thể đổi **4 chế độ gia sư**:

    | Chế độ | Phong cách hỗ trợ |
    | :--- | :--- |
    | **Standard** | Giải thích rõ ràng, mạch lạc, bám sát trích dẫn trong tài liệu |
    | **Socratic** | Không đưa ngay đáp án mà đặt câu hỏi gợi mở để bạn tự suy luận |
    | **Intuitive** | Giải thích trực quan bằng ẩn dụ, ví dụ đời thường dễ hình dung |
    | **Exam** | Nhấn mạnh trọng tâm thi cử, bẫy thường gặp và cách trình bày ăn điểm |

  - **Ghi chú song song**: Soạn Markdown + công thức toán **KaTeX** + sơ đồ **Mermaid**, chèn liên kết đoạn `[[unit:N|Nhãn]]`, dùng trợ lý AI để trau chuốt câu chữ, tóm tắt hoặc **kiểm tra hiểu bài theo phương pháp Feynman**.
  - **Thẻ nhớ & Quiz AI**: Tạo thẻ nhớ Q&A / Cloze hoặc câu hỏi trắc nghiệm và tự luận theo thang tư duy **Bloom**, có AI chấm điểm và gom câu sai để ôn lại.
  - **Tóm tắt & Mindmap**: Tạo hướng dẫn học tập, bảng thuật ngữ (Glossary), Cheatsheet và sơ đồ tư duy Mermaid xuất được ra tệp.
  - **Study Coach**: Theo dõi độ thành thạo theo từng chương/đơn vị và chỉ ra đúng phần bạn cần củng cố.

---

### 4.5. Môn học và AI hỏi đáp đa nguồn

Khi ôn thi hoặc nghiên cứu một chủ đề lớn gồm nhiều giáo trình, slide, bài báo web và bài giảng YouTube, hãy gom tất cả vào một **Môn học (`/courses`)**:

- **AI Hỏi đáp liên sách (Cross-Doc RAG)**: Hỏi một câu và nhận câu trả lời tổng hợp từ nhiều nguồn kèm trích dẫn rõ nguồn nào, đoạn nào. Hỗ trợ **rẽ nhánh cuộc trò chuyện (Branch)** để đào sâu một hướng khác mà không làm rối mạch chat chính.
- **Các lệnh slash nhanh trong Môn học**:
  - `/compare` — Lập bảng so sánh quan điểm, định nghĩa hoặc phương pháp giữa các tài liệu.
  - `/contradictions` — Phát hiện điểm mâu thuẫn hoặc khác biệt giữa các nguồn.
  - `/summarize` — Tóm tắt cấu trúc sâu toàn môn hoặc theo phạm vi nguồn bạn chọn.
  - `/quiz` và `/flashcards` — Tạo nhanh câu hỏi luyện tập và thẻ nhớ xuyên tài liệu.
- **Studio học liệu tích hợp**: Tạo và quản lý **Kế hoạch học tập**, **Đề thi tổng hợp**, **Đồ thị tri thức (Knowledge Graph)**, **Deep Research** và **Audio tóm tắt**. Khi AI đề xuất cập nhật học liệu trong môn học, PageWise luôn hiển thị **Action Card xác nhận** để bạn duyệt trước khi lưu.

---

### 4.6. AI Chat, Artifact Studio và Plugin AI

Mở **AI Chat (`/chat`)** khi bạn cần một trợ lý AI toàn năng để trao đổi, tạo tài liệu Office chuyên nghiệp hoặc tự động hóa quy trình học tập.

#### A. Artifact Studio — Soạn và xuất tệp Office chuẩn Ribbon ngay trong khung chat

Dùng lệnh `/artifact <yêu cầu>` để AI tạo tài liệu có thể **chỉnh sửa trực tiếp**, và dùng `/export <yêu cầu>` để xuất bản mới nhất thành tệp tải về máy:

```text
1. /artifact Tạo bảng tính Theo dõi giờ học. Thứ hai 2 giờ, thứ ba 3 giờ. Thêm dòng tổng bằng công thức và cố định hàng tiêu đề.
2. Trong bảng Theo dõi giờ học, đổi thứ ba thành 4 giờ. Giữ nguyên công thức và định dạng.
3. /export Xuất bản mới nhất của bảng Theo dõi giờ học thành gio-hoc.xlsx.
```

| Loại tài liệu | Bạn có thể chỉnh sửa trực tiếp những gì? |
| :--- | :--- |
| **Word (`.docx`)** | Thanh Ribbon định dạng chữ, khổ giấy A4/Letter, đầu & chân trang, đánh số trang, bảng biểu (gộp/tách ô), bình luận lề, tìm & thay thế (`Ctrl+F` / `Ctrl+H`), chèn ảnh/biểu đồ và xuất `.docx` / in PDF |
| **Excel (`.xlsx`, `.csv`, `.tsv`)** | Thanh công thức hỗ trợ `SUM`, `AVERAGE`, `IF`, `IFERROR`, `SUMIF`, `COUNTIF`, `VLOOKUP`..., điền nhanh `Ctrl+D` / `Ctrl+R`, định dạng có điều kiện, tiền **VND**, cố định hàng tiêu đề, dán trực tiếp từ Excel và chèn biểu đồ gắn vùng dữ liệu |
| **PowerPoint (`.pptx`)** | Biên tập slide đa lớp, chọn nhiều đối tượng (`Shift + nhấp`) để căn chỉnh/giãn đều, chèn ảnh/biểu đồ, ghi chú diễn giả, hiệu ứng chuyển trang (**Mờ dần / Đẩy / Quét**) và **Trình chiếu toàn màn hình** |
| **Định dạng trực quan & kỹ thuật** | **Markdown**, **Bảng trắng**, **Biểu đồ (SVG/PNG)**, **Thiết kế SVG nhiều lớp** (poster, infographic, banner), **Thẻ học**, **HTML/React**, **Mermaid**, **LaTeX**, **Mã nguồn (JSON/XML/YAML)**, **Lịch `.ics`** |

**An toàn khi chỉnh sửa trong Artifact Studio**:
- **Office QA Banner**: Tự động rà soát lỗi trình bày, tràn chữ hoặc lỗi công thức trước khi bạn xuất tệp.
- **Lưu & Phiên bản**: Nhấn **Lưu** (`Ctrl + S` / `⌘ + S`) để tạo một phiên bản mới *(dấu `●` báo đang có thay đổi chưa lưu)*. Dùng **`Ctrl + Z`** để hoàn tác và mở **Diff** để so sánh thay đổi giữa các phiên bản.
- Xem hướng dẫn đầy đủ từng phím tắt và công thức tại **[docs/artifact-studio.vi.md](docs/artifact-studio.vi.md)**.

#### B. Extension Studio, Playbook mẫu & Máy chủ MCP

- **Cài Playbook trong 10 giây**: Mở **Tùy chỉnh Chat AI → Extension Studio → Plugin & thư viện → Thư viện mẫu**, xem trước rồi cài bộ Playbook có sẵn để dùng ngay các lệnh:
  - `/critique` — Phản biện lập luận & chỉ ra lỗ hổng tư duy
  - `/exam-drill` — Luyện đề chuyên sâu theo mục tiêu
  - `/exec-brief` — Tóm tắt điều hành ngắn gọn, sắc bén
  - `/atomic-notes` — Tách kiến thức thành các ghi chú nguyên tử dễ liên kết
- **Tự tạo Plugin AI & kết nối MCP**: Vào **Tùy chỉnh Chat AI → Plugin AI** (hoặc **Cài đặt → Công cụ & Quyền**) để nhập tệp plugin JSON tạo lệnh slash `/<id>-<slug>`, kỹ năng chuyên môn hoặc kết nối công cụ từ máy chủ **MCP** ngoài.
- Xem hướng dẫn chi tiết tại **[docs/chat-plugins.vi.md](docs/chat-plugins.vi.md)**.

---

### 4.7. Kho Ghi chú và sơ đồ Canvas

Mở **Ghi chú (`/notes`)** để xây dựng "bộ não thứ hai" gắn liền với mọi tài liệu bạn đã đọc:

- **Liên kết 2 chiều & nhúng từng đoạn**:
  - Liên kết ghi chú bằng `[[Tên ghi chú]]`.
  - Gắn mã đoạn `^ma-doan` ở cuối bất kỳ đoạn văn nào (ví dụ: `Mỗi cạnh nối hai đỉnh. ^canh-1`), sau đó liên kết tới đúng đoạn đó bằng `[[Đồ thị#^canh-1|Định nghĩa]]` hoặc nhúng trực tiếp nội dung đoạn bằng `![[Đồ thị#^canh-1]]`.
- **Tìm kiếm nâng cao** (không phân biệt chữ hoa và dấu tiếng Việt):

  | Cú pháp ví dụ | Ý nghĩa |
  | :--- | :--- |
  | `tag:#ai` | Tìm theo thẻ `#ai` (gồm cả thẻ con như `ai/rag`) |
  | `path:"Dự án/Tuần 1" -tag:archive` | Tìm trong thư mục cụ thể và loại trừ thẻ `archive` |
  | `task:open` / `task:done` / `task:any` | Lọc các đầu việc Markdown chưa xong hoặc đã xong |
  | `property:status="Đang làm"` | Lọc theo thuộc tính trong ghi chú |
  | `link:"Đồ thị"` | Tìm các ghi chú có liên kết tới `Đồ thị` |
  | `is:pinned` · `is:daily` · `is:linked` | Lọc ghi chú đã ghim, ghi chú ngày hoặc gắn tài liệu |

- **Từ kết quả tìm kiếm → Sơ đồ Canvas & `.drawio`**:
  - Nhấn **Tạo Canvas** sau khi tìm kiếm để tự động bày toàn bộ ghi chú khớp điều kiện cùng các mũi tên liên kết lên bảng trực quan.
  - Hỗ trợ nhập/xuất trực tiếp tệp **`.drawio` / `.xml`** (tương thích diagrams.net) và lưu định dạng gốc `.canvas`.
  - Xem hướng dẫn chi tiết tại **[docs/notes-canvas.vi.md](docs/notes-canvas.vi.md)**.

---

### 4.8. Ôn tập Thẻ nhớ FSRS

Mở **Thẻ nhớ (`/flashcards`)** để biến kiến thức vừa đọc thành trí nhớ dài hạn:

- Hỗ trợ tạo thẻ thủ công hoặc tạo tự động bằng AI từ tài liệu/ghi chú ở dạng **Hỏi–Đáp (Q&A)** và **Điền khuyết (Cloze)**.
- Khi vào màn hình ôn tập (`/flashcards/review`), lật thẻ và chọn mức độ nhớ (**Again / Hard / Good / Easy**). Thuật toán **FSRS (`ts-fsrs`)** sẽ tự tính khoảng cách lặp lại tối ưu cho riêng từng thẻ.
- Có thể **xuất bộ thẻ sang Anki (`.apkg`)** nếu bạn muốn ôn thêm trên ứng dụng Anki.

> [!TIP]
> **Ôn thẻ nhanh trên điện thoại / máy tính bảng**: Khi bật PageWise trong mạng LAN (xem [Mục 9](#9-tùy-chỉnh-nâng-cao-và-mạng-lan)), hãy mở PageWise trên trình duyệt điện thoại rồi chọn **Thêm vào màn hình chính (Add to Home Screen)** để tạo lối tắt mở thẳng trang ôn thẻ.

---

### 4.9. Tiện ích mở rộng Web Clipper

Lưu nhanh bài viết web, bài báo arXiv, video YouTube hoặc đoạn văn bản bôi đen từ trình duyệt về PageWise chỉ bằng 1 cú nhấp:

1. Mở `chrome://extensions` (Chrome/Brave) hoặc `edge://extensions` (Edge).
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc phải trên.
3. Nhấn **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `extensions/pagewise-clipper` trong dự án.
4. Trong PageWise, mở **Cài đặt → Chẩn đoán** (`/settings?tab=diagnostics`) → mục **Web Clipper** → nhấn **Tạo token**. *(Nếu muốn giới hạn nguồn truy cập, thêm `chrome-extension://<extension-id>` vào danh sách Origin cho phép.)*
5. Mở popup tiện ích trên trình duyệt, dán địa chỉ máy chủ (ví dụ `http://localhost:3000`) cùng token vừa tạo rồi lưu. Từ giờ bạn có thể bôi đen văn bản trên bất kỳ trang web nào → chuột phải → **Save selection to PageWise**.

Xem thêm tại **[extensions/pagewise-clipper/README.md](extensions/pagewise-clipper/README.md)**.

---

## 5. Cập nhật phiên bản mới từ GitHub

Khi PageWise có tính năng mới hoặc bản sửa lỗi, làm theo đúng các bước dưới đây để cập nhật an toàn mà **không mất dữ liệu**.

### Bước chuẩn bị (bắt buộc)

1. **Tắt PageWise**: Nhấn `Ctrl + C` tại cửa sổ Terminal đang chạy ứng dụng.
2. **Sao lưu thư mục `data/`**: Sao chép toàn bộ thư mục `data/` ra một nơi an toàn **bên ngoài thư mục dự án** (ví dụ `D:\Backups\pagewise-data`).

### Cách 1: Cập nhật bằng Git — Khuyên dùng

Nếu trước đó bạn cài bằng `git clone`, chỉ cần mở Terminal tại thư mục dự án và chạy:

```bash
git pull origin main
```

Sau đó khởi chạy lại PageWise như bình thường (`start.bat`, `start.command`, `./start.sh` hoặc `npm start`).

**PageWise sẽ tự động lo phần còn lại**:
- Tự cài lại thư viện nếu bản mới có thay đổi gói phụ thuộc.
- Tự build lại bản chạy production nếu mã nguồn thay đổi.
- Tự nâng cấp cấu trúc cơ sở dữ liệu SQLite (`data/pagewise.db`) an toàn mà vẫn giữ nguyên 100% tài liệu, ghi chú và thẻ nhớ cũ.

> [!WARNING]
> **Nếu `git pull` báo xung đột vì bạn lỡ sửa file mã nguồn**: chạy `git stash` rồi chạy lại `git pull origin main`. **Tuyệt đối không** dùng các lệnh dọn sạch như `git clean -fdx` vì có thể xóa nhầm thư mục `data/` của bạn!

Nếu muốn ép build lại hoàn toàn từ đầu sau khi cập nhật:

```bash
npm start -- --rebuild
```

*(Hoặc `.\start.bat --rebuild` trên Windows / `./start.sh --rebuild` trên macOS & Linux.)*

### Cách 2: Cập nhật bằng file ZIP

Nếu trước đó bạn tải bằng **Download ZIP**:

1. Tắt PageWise đang chạy (`Ctrl + C`).
2. Tải file ZIP bản mới nhất từ GitHub và giải nén vào thư mục mới (ví dụ `C:\PageWise-New`).
3. Sao chép **toàn bộ thư mục `data/`** từ thư mục PageWise cũ dán vào `C:\PageWise-New\data\`. *(Có thể chép thêm thư mục `.pagewise/` nếu muốn dùng lại Node 24 LTS portable đã tải trước đó.)*
4. Khởi chạy `start.bat` / `start.command` / `./start.sh` trong thư mục mới.
5. Kiểm tra lại thư viện, ghi chú và thẻ nhớ đã đầy đủ rồi mới xóa thư mục cũ.

> [!NOTE]
> **Nâng cấp từ phiên bản cục bộ cũ (`data/workspaces/<id>/`)**: Nếu máy bạn có đúng 1 thư mục workspace cũ và chưa có `data/pagewise.db` ở thư mục gốc, PageWise sẽ tự động tái sử dụng tại chỗ. Nếu có nhiều thư mục, Terminal sẽ liệt kê danh sách để bạn chọn qua biến `PAGEWISE_DATA_DIR`.

---

## 6. Sao lưu và chuyển dữ liệu sang máy khác

### Cách 1: Sao lưu & khôi phục nhanh ngay trong ứng dụng (Khuyên dùng)

1. Mở **Cài đặt → Chẩn đoán** (`/settings?tab=diagnostics`) → mục **Sao lưu và khôi phục**.
2. Nhấn **Tải bản sao lưu (.zip)** để xuất bản chụp SQLite cùng các tệp trong `uploads/`, `note-assets/`, `course-audio/`.
   - *Mặc định*: File ZIP **không kèm** khóa mã hóa `.secret` để an toàn hơn. Nếu bạn chuẩn bị chuyển sang máy mới và muốn mang theo luôn API key đã lưu, hãy tích **Kèm khóa mã hóa API (.secret)** và cất file ZIP ở nơi riêng tư, tuyệt đối không chia sẻ cho người khác.
   - *Giới hạn*: Tối đa 10.000 mục, dưới 64 MiB nén và 256 MiB giải nén. Nếu thư viện lớn hơn, hãy dùng **Cách 2**.
3. **Khi cần khôi phục**: Dừng chỉnh sửa trên mọi thiết bị → chọn file `.zip` đáng tin cậy → kiểm tra ngày sao lưu, số tệp, trạng thái khóa rồi bấm **Xác nhận khôi phục**. Dữ liệu cũ luôn được tự động chuyển sang thư mục dự phòng `data/.restore-safety-…/` trước khi thay thế.

### Cách 2: Sao chép toàn bộ thư mục `data/` (Không giới hạn dung lượng)

Toàn bộ dữ liệu cá nhân nằm trong thư mục `data/` (gồm `pagewise.db`, `.secret`, `uploads/`, `note-assets/`, `course-audio/` và plugin):

1. Tắt PageWise trên máy cũ và nén toàn bộ thư mục `data/`.
2. Cài PageWise trên máy mới (xem [Mục 2](#2-cài-đặt-và-khởi-chạy-trong-2-phút)).
3. Giải nén thư mục `data/` vào thư mục dự án trên máy mới *(nếu trước đó bạn tự đặt biến môi trường `PAGEWISE_SECRET`, hãy đặt lại đúng giá trị đó)*.
4. Khởi chạy PageWise.

> [!TIP]
> Nếu bạn muốn đặt thư mục dữ liệu cố định ở ổ đĩa khác (ví dụ `D:\PageWiseData`) để tách biệt hẳn với mã nguồn:
> - **Windows (PowerShell)**: `$env:PAGEWISE_DATA_DIR = "D:\PageWiseData"; npm start`
> - **macOS / Linux**: `PAGEWISE_DATA_DIR="$HOME/PageWiseData" npm start`

---

## 7. Câu hỏi thường gặp

<details>
<summary><strong>1. Dữ liệu sách, ghi chú và tài liệu của tôi có bị tải lên đám mây không?</strong></summary>

Không. Toàn bộ tệp tải lên, cơ sở dữ liệu `data/pagewise.db`, ghi chú, thẻ nhớ và khóa API mã hóa `data/.secret` nằm 100% trên máy tính của bạn. Chỉ khi bạn chủ động nhấn hỏi AI, đoạn ngữ cảnh liên quan mới được gửi tới nhà cung cấp AI bạn đã chọn — hoặc giữ **ngoại tuyến 100%** nếu bạn dùng **Ollama / LM Studio**.
</details>

<details>
<summary><strong>2. Chưa có API Key của OpenAI / Gemini có dùng PageWise được không?</strong></summary>

Có. Bạn vẫn dùng được ngay trình đọc đa định dạng (PDF, EPUB, PPTX, DOCX, Markdown, Web), đánh dấu, Kho Ghi chú Markdown + KaTeX + Mermaid, sơ đồ Canvas (`.drawio`) và ôn tập Thẻ nhớ FSRS mà không cần cấu hình bất kỳ khóa AI nào.
</details>

<details>
<summary><strong>3. Máy tôi chưa cài Node.js và tôi không rành lập trình thì có cài được không?</strong></summary>

Được. Bạn chỉ cần tải ZIP từ GitHub, giải nén rồi nhấp đúp `start.bat` (Windows) hoặc `start.command` (macOS). Bộ khởi chạy sẽ tự tải Node.js 24 LTS portable, cài gói phụ thuộc và tự mở trình duyệt.
</details>

<details>
<summary><strong>4. Cập nhật phiên bản mới bằng <code>git pull</code> có làm mất dữ liệu cũ không?</strong></summary>

Không. Thư mục `data/` được tách riêng và bỏ qua bởi Git. Khi khởi chạy lại sau cập nhật, hệ thống tự động chạy migration an toàn cho SQLite mà giữ nguyên toàn bộ dữ liệu của bạn. Dù vậy, bạn vẫn nên sao lưu thư mục `data/` trước các bản nâng cấp lớn.
</details>

<details>
<summary><strong>5. Artifact Studio có xuất ra file Word, Excel, PowerPoint mở được bằng Microsoft Office không?</strong></summary>

Có. Bạn có thể biên tập trực tiếp bằng thanh Ribbon, kiểm tra lỗi với Office QA, đối chiếu Diff giữa các phiên bản và xuất ra tệp chuẩn `.docx`, `.xlsx`, `.pptx`, `.png`, `.svg` hoặc `.drawio` để mở trong Microsoft Office / Google Workspace / diagrams.net.
</details>

<details>
<summary><strong>6. Tôi có thể truy cập PageWise từ điện thoại hoặc máy tính bảng trong cùng Wi-Fi không?</strong></summary>

Có. Bạn có thể mở truy cập mạng LAN bằng biến `PAGEWISE_HOST=0.0.0.0` kèm mật khẩu bảo vệ `PAGEWISE_BASIC_AUTH_USER` và `PAGEWISE_BASIC_AUTH_PASS` (xem chi tiết tại [Mục 9](#9-tùy-chỉnh-nâng-cao-và-mạng-lan)).
</details>

---

## 8. Khắc phục sự cố thường gặp

Khi gặp lỗi cài đặt, cập nhật hoặc khởi chạy, hãy chạy công cụ chẩn đoán tích hợp ngay trong thư mục dự án:

```bash
npm run doctor
npm run doctor -- --fix
```

Công cụ này tự động kiểm tra phiên bản Node.js LTS, thư viện native (`better-sqlite3`, `sqlite-vec`), đồng bộ PDF worker, quyền ghi thư mục `data/`, bộ nhớ build và trình duyệt headless.

| Tình huống lỗi | Nguyên nhân & Cách xử lý nhanh |
| :--- | :--- |
| **Lỗi `better-sqlite3` / `node-gyp` / native addon** | Thường do máy đang cài Node.js bản lẻ (v23, v25) chưa có binary sẵn. Hãy khởi chạy bằng `start.bat` / `./start.sh` hoặc đặt `PAGEWISE_USE_PORTABLE_NODE=1` để dùng Node 24 LTS portable. |
| **Hết RAM (Out of Memory) trong lần build đầu tiên** | Ép build đơn luồng bằng biến `PAGEWISE_BUILD_CPUS=1`:<br>• PowerShell: `$env:PAGEWISE_BUILD_CPUS="1"; npm start -- --rebuild`<br>• Bash/Zsh: `PAGEWISE_BUILD_CPUS=1 npm start -- --rebuild` |
| **Lỗi khóa tệp hoặc đường dẫn quá dài trên Windows** | Di chuyển thư mục dự án ra đường dẫn ngắn không dấu (ví dụ `C:\PageWise`), đóng các cửa sổ editor/terminal đang giữ `node_modules` rồi chạy lại. |
| **Lỗi hiển thị hoặc lỗi lạ sau khi cập nhật từ GitHub** | Dừng server (`Ctrl + C`), chạy `npm run doctor -- --fix`, rồi khởi động lại với `npm start -- --rebuild`. |

---

## 9. Tùy chỉnh nâng cao và mạng LAN

> [!WARNING]
> **Cảnh báo bảo mật**: Giữ nguyên mặc định `PAGEWISE_HOST=127.0.0.1` khi dùng một mình trên máy cá nhân. Khi mở truy cập trong mạng LAN tin cậy (`PAGEWISE_HOST=0.0.0.0`), **luôn đặt cả `PAGEWISE_BASIC_AUTH_USER` và `PAGEWISE_BASIC_AUTH_PASS`**, ưu tiên dùng HTTPS và **không mở trực tiếp** máy chủ cục bộ này ra Internet công cộng.

| Biến môi trường | Mặc định | Mô tả |
| :--- | :--- | :--- |
| `PAGEWISE_DATA_DIR` | `./data` | Thư mục lưu `pagewise.db`, `.secret` và các tệp tải lên |
| `PAGEWISE_SECRET` | Tự sinh tại `<dataDir>/.secret` | Khóa mã hóa cố định (tối thiểu 32 ký tự) cho API key nhà cung cấp AI |
| `PAGEWISE_HOST` | `127.0.0.1` | Địa chỉ lắng nghe của máy chủ (`0.0.0.0` để chia sẻ trong mạng LAN) |
| `PORT` | `3000` | Cổng HTTP của máy chủ |
| `PAGEWISE_BASIC_AUTH_USER` | *(không đặt)* | Tên đăng nhập HTTP Basic Auth (bắt buộc khi mở mạng LAN) |
| `PAGEWISE_BASIC_AUTH_PASS` | *(không đặt)* | Mật khẩu HTTP Basic Auth (đi kèm `PAGEWISE_BASIC_AUTH_USER`) |
| `PAGEWISE_CLIPPER_ORIGINS` | *(rỗng)* | Danh sách CORS origin (phân tách bằng dấu phẩy) cho `/api/clipper`, ví dụ `chrome-extension://<extension-id>` |
| `PAGEWISE_CLIPPER_TOKEN` | *(không đặt)* | Token bảo mật gửi qua header `X-PageWise-Clipper-Token` cho Web Clipper |
| `PAGEWISE_CHROMIUM_PATH` | *(tự dò)* | Đường dẫn tới tệp thực thi Chromium/Edge cục bộ cho đọc web JS |
| `PAGEWISE_URL_RENDER` | `1` | Đặt `0` để tắt render trang web bằng trình duyệt headless |
| `PAGEWISE_USE_PORTABLE_NODE` | `0` | Đặt `1` để ép dùng Node 24 LTS portable trong `.pagewise/runtime/` |
| `PAGEWISE_BUILD_CPUS` | *(tự chỉnh)* | Giới hạn số luồng CPU khi build (đặt `1` nếu máy ít RAM) |
| `TZ` | Múi giờ hệ thống | Múi giờ IANA để tính ranh giới ngày học (ví dụ `Asia/Ho_Chi_Minh`) |

---

## 10. Dành cho nhà phát triển

PageWise được xây dựng với **Next.js 15 (App Router)**, **React 19**, **TypeScript (`strict`)**, **Tailwind CSS v4**, **SQLite (`better-sqlite3` + FTS5 + `sqlite-vec`)**, **Drizzle ORM**, **Vercel AI SDK** và hệ thống đánh giá chất lượng 5 trụ cột (**`evals/`**).

<details>
<summary><strong>Xem danh sách lệnh npm & quy trình đóng góp mã nguồn</strong></summary>

### Các lệnh npm thông dụng

```bash
npm start                          # Trình chạy thông minh: tự build khi mã đổi, mở tức thì khi không đổi
npm start -- --open                # Như trên và tự động mở trình duyệt
npm start -- --rebuild             # Ép build lại bản production trước khi khởi chạy
npm run dev                        # Chạy máy chủ phát triển Next.js (tách biệt trong .next-dev)
npm run dev:webpack                # Chạy máy chủ phát triển dự phòng bằng Webpack
npm run build                      # Tạo bản build production
npm run check                      # Chạy gộp typecheck + lint + test (Vitest)
npm run eval:quick                 # Đánh giá nhanh 5 trụ cột (code, unit test, RAG/Office QA offline, bench)
npm run eval:standard              # Đánh giá chuẩn (eval:quick + build, smoke:local, test:e2e, test:ui, WCAG)
npm run eval:deep                  # Đánh giá chuyên sâu (eval:standard + Live LLM evals & smoke:office)
npm run eval:compare               # So sánh kết quả chạy gần nhất với evals/baseline.json
npm run doctor                     # Chẩn đoán môi trường & module native (--fix để tự sửa)
npm run browser:install            # Cài Chromium headless shell cho nhập web JS & YouTube
npm run db:generate                # Tạo Drizzle SQLite migration mới vào ./drizzle
npm run db:studio                  # Mở Drizzle Studio để xem cơ sở dữ liệu
npm run smoke:local                # Kiểm tra nhanh các luồng cục bộ sau khi build
npm run smoke:office               # Kiểm tra xuất/nhập tệp Office trong Artifact Studio
npm run test:e2e                   # Kiểm tra E2E bằng Playwright trên dữ liệu tạm
npm run test:ui                    # Kiểm tra hồi quy giao diện responsive trên nhiều màn hình
npm run test:clipper               # Kiểm tra tiện ích Web Clipper MV3 trên hồ sơ trình duyệt tạm
npm run scaffold:feature -- <name> # Tạo khung feature mới theo chuẩn Feature-First kèm eval stub
```

### Quy trình đẩy bản cập nhật lên GitHub

1. Nếu sửa schema trong `src/db/schema/*.ts`, sinh file migration mới (không sửa `CREATE TABLE` thủ công):
   ```bash
   npm run db:generate
   ```
2. Chạy kiểm tra chất lượng trước khi commit:
   ```bash
   npm run eval:quick
   # Hoặc chạy npm run eval:standard khi sửa route, UI, config Next.js, migration hoặc thêm feature mới
   ```
3. Kiểm tra `git status` để chắc chắn không commit thư mục `data/` hay khóa bí mật, sau đó commit & push:
   ```bash
   git add .
   git commit -m "feat: mô tả ngắn gọn tính năng mới"
   git push origin main
   ```

</details>

### Tài liệu chuyên sâu trong kho mã nguồn

- [AGENTS.md](./AGENTS.md) — Kiến trúc Feature-First, quy ước code, migration và quy trình cộng tác với AI.
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Kiến trúc tổng thể và hệ thống plugin sockets (`src/core/`).
- [docs/EVAL_SYSTEM.md](./docs/EVAL_SYSTEM.md) — Hệ thống đánh giá chất lượng 5 trụ cột (`evals/`) và ngưỡng kiểm soát.
- [docs/artifact-studio.vi.md](./docs/artifact-studio.vi.md) — Hướng dẫn chi tiết sử dụng Artifact Studio và chỉnh sửa tệp Office.
- [docs/notes-canvas.vi.md](./docs/notes-canvas.vi.md) — Hướng dẫn tìm kiếm nâng cao, liên kết đoạn và sơ đồ Canvas trong Ghi chú.
- [docs/chat-plugins.vi.md](./docs/chat-plugins.vi.md) — Hướng dẫn tạo và cài đặt Plugin cho AI Chat.
- [extensions/pagewise-clipper/README.md](./extensions/pagewise-clipper/README.md) — Hướng dẫn chi tiết tiện ích mở rộng Web Clipper.

---

## 11. Giấy phép, Quyền riêng tư & Chính sách

Mã nguồn **PageWise** được phát hành theo giấy phép **GNU Affero General Public License v3.0 (AGPL-3.0)** — Copyright (C) 2026 `nhatvo08`.

- **Mã nguồn mở Copyleft:** Bạn được tự do sử dụng, học tập, chỉnh sửa và phân phối lại; nếu bạn sửa đổi và phân phối lại hoặc vận hành bản sửa đổi dưới dạng dịch vụ web cho người khác sử dụng, bạn phải công khai mã nguồn đã sửa theo AGPL-3.0.
- **Thương hiệu độc lập:** Tên gọi **"PageWise"** và logo chính thức không nằm trong phạm vi cấp phép AGPL-3.0 — các bản fork hoặc bản phát hành lại cần đổi tên và biểu trưng riêng.
- **Thành phần bên thứ ba:** Thư viện npm, phông chữ và bộ icon/shape trong `libs/` & `assets/shape-packs/` giữ nguyên giấy phép và nhãn hiệu của chủ sở hữu gốc.

| Tài liệu | Tiếng Việt | Tiếng Anh *(Bản chuẩn chính thức)* |
| :--- | :--- | :--- |
| **Giấy phép mã nguồn (AGPL-3.0)** | *(Xem tóm tắt trong Điều khoản)* | [LICENSE](./LICENSE) |
| **Chính sách Quyền riêng tư** *(App, Desktop, Web Clipper & Landing)* | [docs/policies/PRIVACY.vi.md](./docs/policies/PRIVACY.vi.md) | [PRIVACY.md](./PRIVACY.md) |
| **Điều khoản, Miễn trừ AI & Thương hiệu** | [docs/policies/TERMS.vi.md](./docs/policies/TERMS.vi.md) | [TERMS.md](./TERMS.md) |
| **Chính sách Bảo mật & Báo cáo lỗ hổng** | [docs/policies/SECURITY.vi.md](./docs/policies/SECURITY.vi.md) | [SECURITY.md](./SECURITY.md) |
| **Đóng góp & Phản hồi (Issues / Fork)** | [docs/policies/CONTRIBUTING.vi.md](./docs/policies/CONTRIBUTING.vi.md) | [CONTRIBUTING.md](./CONTRIBUTING.md) |
| **Thông báo thành phần bên thứ ba** | [docs/policies/THIRD_PARTY_NOTICES.vi.md](./docs/policies/THIRD_PARTY_NOTICES.vi.md) | [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) |
