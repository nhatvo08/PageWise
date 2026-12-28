# Đóng góp & Phản hồi cho PageWise

**Cập nhật lần cuối:** 28/12/2026  
**Bản chuẩn tiếng Anh:** [CONTRIBUTING.md](../../CONTRIBUTING.md) *(Trong trường hợp có khác biệt, bản tiếng Anh tại thư mục gốc là bản chuẩn chính thức.)*

Cảm ơn bạn đã quan tâm đến **PageWise**!

---

## 1. Cách bạn có thể đóng góp ngay lúc này

Mọi phản hồi từ người dùng đều rất quý giá để hoàn thiện PageWise. Chúng tôi luôn hoan nghênh bạn đóng góp thông qua **GitHub Issues**:

- **Báo lỗi (Bug Reports):** Báo cáo lỗi sập ứng dụng, lỗi hiển thị tài liệu (PDF/EPUB/PPTX/DOCX/Web/YouTube), lỗi lịch ôn tập FSRS hoặc lỗi Web Clipper. Vui lòng kèm theo hệ điều hành, phiên bản Node.js, các bước tái hiện và kết quả lệnh `npm run doctor` *(nhớ xóa bỏ đường dẫn cá nhân hoặc thông tin nhạy cảm trước khi dán)*.
- **Đề xuất tính năng & Góp ý UX:** Đề xuất cải thiện quy trình học, chế độ ôn tập, khả năng tiếp cận (accessibility) hoặc tài liệu hướng dẫn.
- **Góp ý dịch thuật & Tài liệu:** Báo lỗi chính tả, hướng dẫn chưa rõ ràng hoặc chuỗi giao diện Tiếng Việt / Tiếng Anh.
- **Báo cáo bảo mật:** Vui lòng làm theo [SECURITY.vi.md](./SECURITY.vi.md) và báo cáo riêng tư thay vì mở Issue công khai.

Mở Issue tại: [https://github.com/nhatvo08/PageWise/issues](https://github.com/nhatvo08/PageWise/issues)

---

## 2. Chính sách hiện tại về Pull Request (Đóng góp mã nguồn)

Ở giai đoạn hiện tại của dự án, **PageWise tạm thời chưa tiếp nhận Pull Request (đóng góp mã nguồn) từ bên ngoài**.

### Lý do
- **Quản trị bản quyền rõ ràng:** Duy trì quyền sở hữu thống nhất cho mã nguồn lõi giúp tránh các phức tạp pháp lý về thỏa thuận bản quyền đóng góp (CLA) trong lúc sản phẩm vẫn đang phát triển nhanh.
- **Kiến trúc & Bộ kiểm chuẩn nghiêm ngặt:** PageWise áp dụng ranh giới kiến trúc Feature-First và hệ thống kiểm định tự động 5 trụ cột (`AGENTS.md`, `evals/`).

### Nếu bạn muốn tùy biến PageWise thì sao?
- **Tự do Fork theo AGPL-3.0:** Vì PageWise là mã nguồn mở theo giấy phép **GNU AGPL-3.0** ([LICENSE](../../LICENSE)), bạn hoàn toàn có quyền fork kho mã nguồn, tự chỉnh sửa cho nhu cầu cá nhân hoặc duy trì bản fork cộng đồng riêng — chỉ cần tuân thủ điều khoản AGPL-3.0 và [Chính sách Thương hiệu](./TERMS.vi.md#3-chính-sách-thương-hiệu--nhận-diện-trademark-policy) (đổi tên và logo riêng cho bản phân phối của bạn).
- **Xây dựng Plugin AI Chat:** Bạn có thể mở rộng khả năng của AI Chat mà không cần sửa mã nguồn lõi bằng cách tạo Plugin ngoài hoặc tích hợp MCP (xem [docs/chat-plugins.vi.md](../chat-plugins.vi.md)).
- **Chia sẻ hướng sửa trong Issue:** Nếu bạn tìm ra lỗi kèm đoạn chẩn đoán hoặc gợi ý sửa ngắn, cứ chia sẻ trong GitHub Issue. *(Lưu ý: các Pull Request gửi trực tiếp có thể được đóng mà không merge.)*

Khi dự án mở nhận Pull Request từ cộng đồng trong tương lai, tài liệu này sẽ được cập nhật kèm quy trình đóng góp đầy đủ.

---

## 3. Quy tắc ứng xử cộng đồng

Khi tham gia trao đổi trên GitHub Issues hoặc Discussions:
- Tôn trọng, xây dựng và kiên nhẫn với mọi người.
- Không đăng nội dung quấy rối, spam, tài liệu vi phạm bản quyền hoặc dữ liệu cá nhân/riêng tư (của bạn hay người khác).
- Giữ báo cáo lỗi và thảo luận tập trung, dễ tái hiện và liên quan đến PageWise.
