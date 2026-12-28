# Chính sách Bảo mật (Security Policy)

**Cập nhật lần cuối:** 28/12/2026  
**Bản chuẩn tiếng Anh:** [SECURITY.md](../../SECURITY.md) *(Trong trường hợp có khác biệt, bản tiếng Anh tại thư mục gốc là bản chuẩn chính thức.)*

---

## 1. Các phiên bản được hỗ trợ vá lỗi bảo mật

Các bản vá bảo mật được duy trì cho phiên bản phát hành mới nhất và nhánh `main` của `github.com/nhatvo08/PageWise`, bao gồm tiện ích **PageWise Web Clipper** trong `extensions/pagewise-clipper/`.

| Thành phần | Được hỗ trợ |
| :--- | :--- |
| Nhánh `main` mới nhất / bản phát hành mới nhất | Có |
| PageWise Web Clipper (bản mới nhất trong `extensions/pagewise-clipper/`) | Có |
| Các commit cũ hoặc bản fork đã chỉnh sửa của bên thứ ba | Không |

---

## 2. Cách báo cáo lỗ hổng bảo mật

**Vui lòng KHÔNG mở GitHub Issue công khai cho các lỗ hổng bảo mật.** Việc công khai chi tiết lỗ hổng khi chưa có bản vá có thể gây rủi ro cho người dùng đang chạy cục bộ hoặc chia sẻ qua mạng LAN.

Hãy báo cáo riêng tư qua một trong hai kênh sau:

1. **GitHub Private Vulnerability Reporting (Ưu tiên):**  
   Vào mục **Security** → **Advisories** → **Report a vulnerability** trên repo:  
   [https://github.com/nhatvo08/PageWise/security/advisories/new](https://github.com/nhatvo08/PageWise/security/advisories/new)
2. **Email bảo mật trực tiếp:**  
   `[your-contact-email@example.com]` *(thay bằng email của tác giả trước khi công khai)*  
   Ghi rõ tiêu đề dạng: `[SECURITY] PageWise: <tóm tắt ngắn gọn>`.

### Thông tin nên đính kèm trong báo cáo
- Thành phần bị ảnh hưởng (ví dụ: API route Next.js, Web Clipper MV3, SSRF khi nhập URL, bộ lọc XSS cho Markdown/HTML/SVG, xử lý đường dẫn tệp tải lên/sao lưu ZIP, Basic Auth chế độ LAN, hoặc script khởi chạy).
- Các bước tái hiện rõ ràng (hoặc mã minh họa tối giản).
- Mức độ tác động thực tế.
- Đề xuất hướng khắc phục (nếu có).

### Thời gian phản hồi dự kiến
PageWise là dự án duy trì độc lập, nên thời gian xử lý theo nỗ lực tốt nhất:
- **Xác nhận tiếp nhận:** Trong vòng **3–7 ngày**.
- **Ưu tiên khắc phục:** Các lỗi nghiêm trọng/cao (RCE, đọc/ghi tệp tùy ý, vượt qua SSRF, XSS khi hiển thị tài liệu/ghi chú, lộ khóa bí mật) sẽ được xử lý trước tiên.
- **Công bố có phối hợp:** Chúng tôi sẽ phối hợp xác minh bản vá trước khi công bố thông báo bảo mật và ghi công người báo cáo (trừ khi bạn muốn ẩn danh).

---

## 3. Phạm vi bảo mật & Mô hình mối đe dọa

PageWise là **ứng dụng Local-First dành cho một người dùng** chạy trên máy cá nhân (`127.0.0.1` theo mặc định).

### Trong phạm vi (In Scope)
- **Đọc/ghi tệp tùy ý / Path Traversal** khi tải tệp lên, sao lưu/khôi phục ZIP hoặc truy xuất đường dẫn media.
- **Cross-Site Scripting (XSS)** hoặc chèn mã HTML/SVG/Mermaid độc hại khi hiển thị PDF, EPUB, DOCX, Markdown, trang web đã lưu hoặc câu trả lời AI.
- **SSRF / gọi mạng ngoài không an toàn** vượt qua `src/lib/security/safe-fetch.ts` hoặc `url-guard.ts`.
- **Vượt qua CSRF / kiểm tra Origin** hoặc vượt qua xác thực token Web Clipper trên `/api/clipper` và các API thay đổi dữ liệu.
- **Vượt qua xác thực** khi đã bật `PAGEWISE_BASIC_AUTH_USER` và `PAGEWISE_BASIC_AUTH_PASS` ở chế độ mạng LAN.
- **Rò rỉ khóa API AI đã mã hóa** hoặc `data/.secret` qua API, nhật ký (log) hoặc bản xuất.
- **Chèn lệnh (Command Injection)** trong các script khởi chạy hoặc tích hợp công cụ cục bộ.

### Ngoài phạm vi (Out of Scope)
- Máy tính cá nhân của người dùng đã bị chiếm quyền trực tiếp ở mức hệ điều hành (khi kẻ tấn công đã có quyền shell của người dùng OS thì đã có thể đọc `./data/`).
- Tự mở trực tiếp PageWise ra Internet công cộng mà không có Basic Auth, reverse proxy hay HTTPS (đã được cảnh báo rõ trong `README.md` và `TERMS.md`).
- Lỗ hổng của các nhà cung cấp AI đám mây bên thứ ba hoặc của các Plugin AI Chat / máy chủ MCP bên ngoài do người dùng tự cài đặt.
- Lỗi quá tải cục bộ chỉ xảy ra khi chính chủ máy tự nhập tệp quá lớn cố tình gây nặng máy (trừ khi dẫn tới lỗi bảo mật có thể khai thác từ xa).

---

## 4. Khuyến nghị bảo mật cho người dùng

1. **Giữ mặc định `PAGEWISE_HOST=127.0.0.1`** khi chỉ dùng trên máy cá nhân.
2. **Khi bật mạng LAN (`PAGEWISE_HOST=0.0.0.0`):** Luôn đặt mật khẩu mạnh cho `PAGEWISE_BASIC_AUTH_USER` và `PAGEWISE_BASIC_AUTH_PASS`, đồng thời đặt sau HTTPS (reverse proxy cục bộ hoặc Tailscale/VPN) thay vì mở thẳng cổng `3000` ra Internet.
3. **Bảo vệ Web Clipper:** Tạo mã `PAGEWISE_CLIPPER_TOKEN` trong **Cài đặt → Chẩn đoán** và giới hạn `PAGEWISE_CLIPPER_ORIGINS` khi cần.
4. **Không chia sẻ hoặc commit thư mục `./data/`:** Thư mục này chứa toàn bộ cơ sở dữ liệu SQLite, tài liệu và khóa mã hóa `./data/.secret`.
5. **Kiểm tra nguồn Plugin bên thứ ba:** Chỉ bật các Plugin AI Chat hoặc máy chủ MCP mà bạn hiểu rõ và tin tưởng.
