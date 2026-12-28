# Điều khoản Sử dụng, Miễn trừ Trách nhiệm & Chính sách Thương hiệu

**Cập nhật lần cuối:** 28/12/2026  
**Bản quyền:** Copyright (C) 2026 `nhatvo08`  
**Bản chuẩn tiếng Anh:** [TERMS.md](../../TERMS.md) *(Trong trường hợp có khác biệt về diễn giải pháp lý, bản tiếng Anh tại thư mục gốc là bản chuẩn chính thức.)*

---

## 1. Giấy phép phần mềm (GNU AGPL-3.0)

Mã nguồn **PageWise** là phần mềm tự do và mã nguồn mở theo giấy phép **GNU Affero General Public License v3.0 (AGPL-3.0)**. Xem toàn văn giấy phép tại [LICENSE](../../LICENSE).

Tóm tắt dễ hiểu *(không thay thế hiệu lực pháp lý của tệp `LICENSE`)*:
- **Bạn được phép** tải về, chạy, nghiên cứu, chỉnh sửa và phân phối lại mã nguồn PageWise cho mục đích cá nhân, học tập hoặc thương mại với điều kiện tuân thủ đầy đủ các điều khoản của **AGPL-3.0**.
- **Nghĩa vụ Copyleft & Dịch vụ mạng:** Nếu bạn phân phối bản đã chỉnh sửa — hoặc đưa bản đã chỉnh sửa lên máy chủ để người khác truy cập qua mạng (ví dụ mở thành dịch vụ web / SaaS) — bạn **bắt buộc** phải công khai mã nguồn tương ứng của bản đã chỉnh sửa đó theo giấy phép **AGPL-3.0**.
- **Thành phần bên thứ ba:** AGPL-3.0 áp dụng cho mã nguồn gốc của PageWise. Các gói thư viện npm, phông chữ và bộ icon/shape bên thứ ba vẫn giữ nguyên giấy phép và quyền thương hiệu của chủ sở hữu gốc (chi tiết tại [THIRD_PARTY_NOTICES.vi.md](./THIRD_PARTY_NOTICES.vi.md)).

---

## 2. Miễn trừ trách nhiệm quan trọng (AI, Nội dung & Bảo mật cục bộ)

### 2.1 Không bảo hành ("NGUYÊN TRẠNG — AS IS")
Theo Điều 15–16 của GNU AGPL-3.0, PageWise được cung cấp ở trạng thái **"NGUYÊN TRẠNG" (AS IS)**, không đi kèm bất kỳ cam kết bảo hành rõ ràng hay ngầm định nào (bao gồm độ chính xác, tính phù hợp cho mục đích cụ thể hay an toàn dữ liệu). Bạn có trách nhiệm tự sao lưu định kỳ thư mục `./data/`.

### 2.2 Miễn trừ trách nhiệm đối với nội dung do AI tạo ra
PageWise có thể kết nối tới các mô hình AI (đám mây hoặc cục bộ) để tạo giải thích, tóm tắt, trích dẫn, thẻ nhớ, câu hỏi trắc nghiệm, kế hoạch học tập, sơ đồ và tệp Office (`.docx`, `.xlsx`, `.pptx`).
- **Luôn kiểm chứng thông tin quan trọng:** Mô hình AI có thể tạo thông tin sai lệch ("ảo giác"), bỏ sót ngữ cảnh hoặc đọc nhầm công thức/bảng biểu.
- **Không phải tư vấn chuyên môn:** Nội dung AI chỉ phục vụ hỗ trợ học tập cá nhân, **không** thay thế tư vấn y tế, pháp lý, tài chính, kỹ thuật hay kết quả chấm điểm học thuật chính thức.
- **Chi phí và điều khoản AI bên thứ ba:** Khi dùng API đám mây (OpenAI, Google Gemini, Anthropic...), bạn tự chịu trách nhiệm về chi phí API, giới hạn lưu lượng và việc tuân thủ điều khoản dịch vụ của nhà cung cấp AI đó.

### 2.3 Trách nhiệm của người dùng đối với tài liệu nhập vào & Bản quyền
PageWise và PageWise Web Clipper là công cụ hỗ trợ học tập và lưu trữ cá nhân đa năng.
- Bạn hoàn toàn tự chịu trách nhiệm đảm bảo mình có quyền hợp pháp (quyền sở hữu, giấy phép hoặc phạm vi sử dụng cá nhân/học tập hợp lý theo luật pháp địa phương) khi nhập, lưu trữ, trích xuất phụ đề hoặc xử lý bất kỳ tệp PDF, sách điện tử, tài liệu Office, bài viết web, bài đăng mạng xã hội hay video YouTube nào vào PageWise.
- Bạn cần tôn trọng điều khoản sử dụng và bản quyền của các trang web và tác giả nội dung gốc. PageWise không cổ vũ hay tiếp tay cho hành vi vi phạm bản quyền hoặc phát tán trái phép tài liệu có bản quyền.

### 2.4 Bảo mật cục bộ, Chia sẻ mạng LAN & Plugin / MCP bên thứ ba
- **Giữ kín `data/.secret`:** Không bao giờ commit thư mục `./data/`, `./data/pagewise.db` hoặc `./data/.secret` lên kho công khai hay chia sẻ cho người không tin cậy.
- **Mở mạng LAN (`PAGEWISE_HOST=0.0.0.0`):** PageWise mặc định chỉ chạy trên `127.0.0.1`. Nếu bạn mở truy cập trong mạng LAN, bạn phải tự cấu hình `PAGEWISE_BASIC_AUTH_USER`, `PAGEWISE_BASIC_AUTH_PASS` (và HTTPS khi cần), đồng thời **không** mở trực tiếp máy chủ cục bộ ra Internet công cộng.
- **Plugin AI Chat & Máy chủ MCP bên thứ ba:** Việc cài đặt Plugin hoặc máy chủ MCP bên ngoài sẽ cấp cho chúng quyền tương tác trong môi trường cục bộ của bạn. Chỉ cài đặt công cụ từ nguồn bạn thực sự tin tưởng.

---

## 3. Chính sách Thương hiệu & Nhận diện (Trademark Policy)

Mặc dù mã nguồn PageWise được cấp phép theo **AGPL-3.0**, **giấy phép AGPL-3.0 không cấp quyền sử dụng thương hiệu** đối với tên **"PageWise"**, biểu trưng/logo (`public/pagewise-*.png`) hay bộ nhận diện chính thức của dự án.

Chính sách này nhằm bảo vệ người dùng khỏi sự nhầm lẫn, giả mạo hoặc bản phân phối độc hại — đặc biệt trên GitHub, các trang tải phần mềm desktop và kho tiện ích trình duyệt (Chrome Web Store, Edge Add-ons, Firefox Add-ons).

### 3.1 Những điều bạn ĐƯỢC PHÉP làm
Không cần xin phép trước, bạn có thể:
- Nhắc đến tên "PageWise" một cách trung thực khi giới thiệu, đánh giá, viết hướng dẫn hoặc dẫn liên kết tới dự án chính thức (`https://github.com/nhatvo08/PageWise`).
- Ghi rõ bản fork hoặc sản phẩm phái sinh của bạn là *"dựa trên PageWise"* (*"based on PageWise"*) để tuân thủ nghĩa vụ ghi công của AGPL-3.0, với điều kiện dự án của bạn dùng **tên gọi và logo riêng biệt**.
- Mô tả tiện ích/plugin tương thích là *"dành cho PageWise"* (ví dụ: *"Plugin đồng bộ Anki cho PageWise"*), miễn không gây hiểu nhầm là sản phẩm chính chủ.

### 3.2 Những điều KHÔNG ĐƯỢC làm khi chưa có sự đồng ý bằng văn bản
- **Không phát hành bản fork hoặc bản chỉnh sửa dưới tên "PageWise"** (hoặc tên gây nhầm lẫn tương tự) hay sử dụng logo/biểu tượng chính thức của PageWise. Khi phân phối bản fork, dịch vụ web, bộ cài desktop hoặc bản sửa đổi của Web Clipper, bạn **phải đổi tên và logo riêng**.
- **Không đăng tải bản sao không chính thức của PageWise Web Clipper** lên Chrome Web Store, Microsoft Edge Add-ons, Firefox Add-ons hay kho ứng dụng khác dưới tên hoặc logo PageWise.
- **Không ngụ ý sự liên kết, tài trợ hay bảo chứng chính thức** từ `nhatvo08` hoặc dự án PageWise.

### 3.3 Xin phép sử dụng thương hiệu hoặc báo cáo giả mạo
- **GitHub Issues:** [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)
- **Email liên hệ:** `[your-contact-email@example.com]` *(thay bằng email của tác giả trước khi phát hành lên Store)*
