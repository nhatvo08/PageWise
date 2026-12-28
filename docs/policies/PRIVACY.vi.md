# Chính sách Quyền riêng tư

**Cập nhật lần cuối:** 28/12/2026  
**Phạm vi áp dụng:** Ứng dụng cục bộ PageWise (mã nguồn & các bộ cài đặt desktop độc lập trong tương lai), tiện ích mở rộng PageWise Web Clipper (trình duyệt) và Trang giới thiệu chính thức (`https://pagewiselandingpage.vercel.app`)  
**Bản chuẩn tiếng Anh:** [PRIVACY.md](../../PRIVACY.md) *(Trong trường hợp có khác biệt về diễn giải pháp lý hoặc khi xét duyệt trên các kho tiện ích trình duyệt, bản tiếng Anh tại thư mục gốc là bản chuẩn chính thức.)*

---

## 1. Cam kết cốt lõi: Local-First & 0% Telemetry

PageWise được xây dựng từ gốc theo triết lý **Local-First** (ưu tiên chạy hoàn toàn trên máy người dùng):

- **Không yêu cầu tài khoản:** Bạn không cần đăng ký hay đăng nhập để sử dụng PageWise.
- **Không có máy chủ trung gian của nhà phát triển:** PageWise không vận hành máy chủ đám mây nào để lưu trữ, đồng bộ hoặc xử lý tài liệu, ghi chú, thẻ nhớ, lịch sử trò chuyện hay khóa API của bạn.
- **0% telemetry trong Ứng dụng và Web Clipper:** Cả ứng dụng PageWise lẫn tiện ích PageWise Web Clipper đều không thu thập dữ liệu phân tích (analytics), chỉ số sử dụng, báo cáo lỗi tự động, mã định danh quảng cáo hay theo dõi hành vi.
- **Không bán hoặc chia sẻ dữ liệu:** Vì nhà phát triển không thu thập dữ liệu học tập của bạn, chúng tôi không bao giờ bán, cho thuê hay chuyển giao dữ liệu đó cho bên thứ ba.

---

## 2. Dữ liệu được lưu cục bộ trên máy của bạn

Toàn bộ dữ liệu học tập nằm ngay trên thiết bị của bạn và do bạn toàn quyền kiểm soát:

| Vị trí lưu trữ | Dữ liệu được lưu | Mục đích |
| :--- | :--- | :--- |
| `PAGEWISE_DATA_DIR` (mặc định: `./data/`) | `pagewise.db` (SQLite + FTS5 + `sqlite-vec`), tài liệu tải lên/nhập vào, ảnh/media lưu ngoại tuyến và bản sao lưu | Lưu thư viện tài liệu, môn học, ghi chú, sơ đồ Canvas, thẻ nhớ (FSRS), bài kiểm tra, hội thoại và vector tìm kiếm ngay trên máy |
| `./data/.secret` (hoặc biến môi trường `PAGEWISE_SECRET`) | Khóa mã hóa cục bộ (tối thiểu 32 ký tự) | Mã hóa khóa API của nhà cung cấp AI được lưu trong SQLite |
| `localStorage` của trình duyệt (trên địa chỉ local) | Tùy chọn giao diện (`pw_theme`, `pw_locale`, `pw_typography`, `pw_split_layout_v1`) | Ghi nhớ giao diện Sáng/Tối/Sepia, ngôn ngữ, kiểu chữ và bố cục chia khung |
| `chrome.storage.local` của Web Clipper | `pwServerUrl` (mặc định `http://localhost:3000`) và `pwClipperToken` (tùy chọn) | Kết nối tiện ích trình duyệt chỉ với máy chủ PageWise do bạn cấu hình |

---

## 3. Các kết nối mạng ra ngoài do người dùng chủ động kích hoạt

PageWise hoạt động ngoại tuyến hoàn toàn cho việc đọc tài liệu, ghi chú, vẽ sơ đồ Canvas và ôn tập thẻ nhớ FSRS. Kết nối mạng ra ngoài **chỉ xảy ra** khi bạn chủ động cấu hình hoặc sử dụng các tính năng sau:

1. **Nhà cung cấp AI (BYOK — Tự dùng khóa API của bạn):**  
   Nếu bạn kết nối nhà cung cấp AI đám mây (như Google Gemini, OpenAI, Anthropic hoặc endpoint tương thích OpenAI), PageWise sẽ gửi câu hỏi và ngữ cảnh liên quan (đoạn trích tài liệu/RAG, ghi chú hoặc hình ảnh/trang PDF được chọn) trực tiếp từ máy bạn tới nhà cung cấp đó. Lưu lượng này chịu sự điều chỉnh của chính sách quyền riêng tư và điều khoản của nhà cung cấp AI bạn chọn. Nếu bạn dùng mô hình chạy cục bộ (như Ollama hoặc LM Studio trên `localhost`), dữ liệu AI không rời khỏi máy bạn.
2. **Nhập trang Web, YouTube & Tìm kiếm Web:**  
   Khi bạn dán đường dẫn trang web, bài báo arXiv hoặc video YouTube (hoặc chủ động bật công cụ tìm kiếm web), máy của bạn sẽ kết nối trực tiếp tới các trang đích đó để tải nội dung bạn yêu cầu.
3. **Tải thành phần chạy lần đầu (Runtime Bootstrapping):**  
   - Bộ khởi chạy 1 chạm (`start.bat`, `start.command`, `start.sh`) có thể tự tải bản **Node.js 24 LTS** portable từ `nodejs.org` (có kiểm tra mã băm SHA-256) vào thư mục `.pagewise/` nếu máy bạn chưa có bản Node.js tương thích.
   - Quá trình cài thư viện (`npm install`) tải các gói mã nguồn mở từ npm registry.
   - Lệnh `npm run browser:install` tải Chromium headless shell của Playwright để hỗ trợ chụp/đọc trang web render bằng JavaScript.
4. **Plugin AI Chat & Máy chủ MCP bên thứ ba:**  
   Nếu bạn tự cài đặt hoặc kết nối Plugin AI Chat hay máy chủ MCP của bên thứ ba, mọi dữ liệu gửi qua các công cụ đó do bạn kiểm soát và tuân theo chính sách của bên phát triển công cụ đó.
5. **Chế độ chia sẻ mạng LAN (tùy chọn):**  
   Mặc định PageWise chỉ lắng nghe trên `127.0.0.1` (localhost). Nếu bạn tự bật `PAGEWISE_HOST=0.0.0.0`, ứng dụng sẽ mở trong mạng nội bộ của bạn. Bạn tự chịu trách nhiệm bảo vệ truy cập LAN (bao gồm đặt `PAGEWISE_BASIC_AUTH_USER` / `PAGEWISE_BASIC_AUTH_PASS` và dùng HTTPS khi cần).

---

## 4. Quyền riêng tư & Quyền trình duyệt của PageWise Web Clipper

Mục này áp dụng cho tiện ích **PageWise Web Clipper (Manifest V3)** phát hành qua GitHub, Chrome Web Store, Microsoft Edge Add-ons hoặc Firefox Add-ons.

### 4.1 Tiện ích truy cập gì và khi nào?
- Tiện ích chỉ hoạt động **theo yêu cầu trực tiếp của bạn** — tức là chỉ khi bạn bấm vào biểu tượng PageWise trên thanh công cụ, bấm nút lưu bài/ghi chú, hoặc chọn **"Lưu đoạn bôi đen vào PageWise"** trong menu chuột phải.
- Tiện ích **không** chạy ngầm để theo dõi việc duyệt web, **không** ghi nhận lịch sử truy cập và **không** gửi dữ liệu tới bất kỳ máy chủ nào của nhà phát triển PageWise.
- Nội dung bạn chọn lưu (URL trang, tiêu đề, đoạn văn bản bôi đen, nội dung bài viết hoặc ảnh bạn chọn lưu ngoại tuyến) được gửi **duy nhất** bằng yêu cầu HTTP `POST` (tắt tự động chuyển hướng) tới `<pwServerUrl>/api/clipper` — chính là máy chủ PageWise cục bộ của bạn (`http://localhost:3000` theo mặc định).

### 4.2 Giải thích từng quyền trình duyệt (Permissions)

| Quyền | Lý do cần thiết |
| :--- | :--- |
| `activeTab` | Cấp quyền tạm thời đọc tab hiện tại **chỉ** khi bạn chủ động bấm tiện ích để lưu bài viết, đoạn bôi đen hoặc bài giảng YouTube. |
| `scripting` | Chạy bộ trích xuất nội dung vào tab đang mở ngay sau khi bạn bấm lưu (ví dụ chọn 1 bài đăng trên bảng tin, mở rộng bình luận hoặc lưu ảnh ngoại tuyến). |
| `storage` | Lưu địa chỉ máy chủ PageWise (`pwServerUrl`) và mã xác thực tùy chọn (`pwClipperToken`) trong `chrome.storage.local` thuộc hồ sơ trình duyệt của bạn. |
| `contextMenus` | Thêm mục **"Lưu đoạn bôi đen vào PageWise"** khi bạn nhấp chuột phải vào văn bản đã bôi đen. |
| `host_permissions` (`http://localhost:*/*`, `http://127.0.0.1:*/*`) | Cho phép tiện ích gửi nội dung đã lưu tới ứng dụng PageWise chạy cục bộ trên máy bạn. |
| `optional_host_permissions` (`http://*/*`, `https://*/*`) | Chỉ được yêu cầu **khi bạn chủ động đồng ý cấp quyền** để kết nối tới địa chỉ PageWise tùy chỉnh trong mạng LAN tin cậy hoặc tải hình ảnh đính kèm để lưu ngoại tuyến. |

### 4.3 Tuân thủ chính sách dữ liệu người dùng của Kho tiện ích (Limited Use)
Việc PageWise Web Clipper xử lý dữ liệu từ API trình duyệt tuân thủ nghiêm ngặt **Chrome Web Store User Data Policy** (bao gồm điều khoản **Limited Use**):
- Dữ liệu chỉ được dùng duy nhất để thực hiện tính năng lưu nội dung web vào máy chủ PageWise của chính bạn.
- Không bao giờ chuyển giao cho bên thứ ba, không dùng cho quảng cáo cá nhân hóa, không dùng để chấm điểm tín dụng/cho vay, và nhà phát triển không sử dụng dữ liệu đó để huấn luyện mô hình AI/ML.

---

## 5. Trang giới thiệu chính thức (`pagewiselandingpage.vercel.app`)

Trang giới thiệu tại `https://pagewiselandingpage.vercel.app` là trang web giới thiệu độc lập được lưu trữ trên hạ tầng **Vercel**, tách biệt hoàn toàn với ứng dụng PageWise cục bộ trên máy bạn:
- Dữ liệu tài liệu, ghi chú, thẻ nhớ và khóa API cục bộ của bạn **không bao giờ** được gửi tới hay truy cập từ trang giới thiệu.
- Như các trang web thông thường, nhà cung cấp hạ tầng (Vercel) có thể tự động ghi nhận nhật ký truy cập kỹ thuật cơ bản (địa chỉ IP, loại trình duyệt, thời gian truy cập) để phân phối nội dung, chống DDoS và đảm bảo vận hành theo chính sách quyền riêng tư của Vercel.

---

## 6. Các bộ cài đặt Desktop độc lập trong tương lai

Khi các bộ cài đặt độc lập (EXE / DMG / AppImage) được phát hành, cam kết **Local-First & 0% Telemetry** vẫn giữ nguyên. Nếu trong tương lai có bổ sung tính năng kiểm tra phiên bản mới (tùy chọn), chính sách này sẽ được cập nhật trước để công bố rõ địa chỉ kết nối và luôn có tùy chọn tắt.

---

## 7. Quyền kiểm soát, Sao lưu & Xóa dữ liệu

Vì toàn bộ dữ liệu nằm trên máy của bạn, bạn có toàn quyền sở hữu và xóa bất kỳ lúc nào:
- **Sao lưu / Xuất dữ liệu:** Dùng tính năng sao lưu ZIP tích hợp trong **Cài đặt** hoặc sao chép trực tiếp thư mục `./data/`.
- **Xóa dữ liệu ứng dụng:** Tắt PageWise và xóa thư mục `./data/` (kèm xóa dữ liệu trang web của `localhost` trong trình duyệt).
- **Xóa dữ liệu Web Clipper:** Gỡ tiện ích PageWise Web Clipper khỏi trình duyệt để xóa toàn bộ cấu hình trong `chrome.storage.local`.

---

## 8. Quyền riêng tư của trẻ em

PageWise là công cụ phần mềm chạy cục bộ và không cố ý thu thập thông tin cá nhân của bất kỳ ai, kể cả trẻ em dưới 13 tuổi (hoặc độ tuổi tương đương theo pháp luật địa phương). Phụ huynh, người giám hộ và giáo viên nên xem xét chính sách quyền riêng tư của các nhà cung cấp AI đám mây bên thứ ba trước khi kết nối.

---

## 9. Cập nhật chính sách & Liên hệ

Chính sách này có thể được cập nhật khi PageWise có thêm bộ cài đặt hoặc tính năng mới; ngày cập nhật ở đầu tài liệu sẽ được điều chỉnh tương ứng.

Mọi thắc mắc về quyền riêng tư hoặc xét duyệt trên kho tiện ích trình duyệt, vui lòng liên hệ:
- **GitHub Issues:** [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)
- **Email liên hệ:** `[your-contact-email@example.com]` *(thay bằng email của tác giả trước khi phát hành lên Store)*
