# Ghi chú và Canvas trong PageWise

## Từ câu hỏi đến sơ đồ

Mở **Ghi chú**, chọn biểu tượng kính lúp ở thanh bên trái và thử `tag:#ai task:open`. Chọn dòng công việc để mở đúng vị trí trong ghi chú. Chọn **Tạo Canvas** để đưa toàn bộ ghi chú tìm được vào sơ đồ, kể cả kết quả nằm sau nút **Xem thêm**.

Mỗi thẻ trỏ đến ghi chú gốc. Mũi tên đi từ ghi chú chứa liên kết đến ghi chú đích. Đường nét đứt biểu thị nội dung nhúng. Nếu hai ghi chú có nhiều liên kết cùng chiều, sơ đồ dùng liên kết đầu tiên. PageWise bỏ qua liên kết đến chính nó, liên kết trong mã, đích ngoài kết quả và tên trùng không xác định được đích.

Thay đổi nội dung ghi chú sẽ được phản ánh trên thẻ. Danh sách thẻ và đường nối được tạo một lần. Để lấy các liên kết mới, chạy lại truy vấn và tạo Canvas mới. Một trang hỗ trợ tối đa 2.000 nút và 6.000 đường nối. Tổng dung lượng JSON của Canvas tối đa 10 MiB.

## Tìm kiếm

Văn bản thông thường dùng FTS5. Truy vấn có toán tử, dấu trừ hoặc ngoặc kép được lọc trong các ghi chú đã tải. Tìm kiếm không phân biệt chữ hoa và dấu tiếng Việt. Dùng khoảng trắng để kết hợp các điều kiện, ngoặc kép cho cụm từ và dấu trừ để loại trừ.

| Truy vấn | Kết quả |
| --- | --- |
| `path:"Dự án/Tuần 1" -tag:archive` | Tìm theo đường dẫn, bỏ qua thẻ lưu trữ |
| `tag:#ai` | Bao gồm thẻ con như `ai/rag` |
| `file:graph content:"đường đi" alias:graph` | Khớp đồng thời tiêu đề, nội dung và tên khác |
| `property:status="Đang làm"` | Khớp tên và giá trị thuộc tính |
| `link:"Đồ thị"` | Có wikilink hoặc nội dung nhúng ghi tên đích này |
| `task:open`, `task:done`, `task:any` | Tìm mục Markdown chưa xong, đã xong hoặc cả hai |
| `is:pinned`, `is:daily`, `is:linked` | Lọc theo trạng thái ghim, ghi chú ngày hoặc gắn tài liệu |

## Liên kết đến một đoạn

Trong ghi chú **Đồ thị**, kết thúc đoạn bằng một khoảng trắng và mã đoạn, chẳng hạn `Mỗi cạnh nối hai đỉnh. ^canh-1`. Có thể đặt mã trên dòng riêng sau danh sách. Mã gồm chữ cái Latin không dấu, chữ số và dấu gạch ngang. Mỗi mã cần duy nhất trong ghi chú.

- Gõ `[[Đồ thị#^` để xem gợi ý mã đoạn.
- Dùng `[[Đồ thị#^canh-1|Định nghĩa]]` để nhảy đến đoạn.
- Dùng `![[Đồ thị#^canh-1]]` trong chế độ **Đọc** để nhúng đoạn đó.

## Chuyển sơ đồ từ draw.io

Từ menu tệp trong Canvas, nhập tệp `.drawio` hoặc `.xml`. Tệp một trang được gộp vào trang hiện tại. Tệp nhiều trang được thêm thành các trang riêng khi Canvas đã có nội dung. Có thể dùng Ctrl+Z để hoàn tác lần nhập. Nếu một trang nén không đọc được, thao tác nhập dừng để tránh bỏ sót trang đó.

Khi xuất `.drawio`, cả lớp ẩn và đối tượng ẩn đều có trong tệp có thể chỉnh sửa. Kiểm tra trước khi chia sẻ. Các kiểu tùy chỉnh, văn bản HTML, hình đặc thù và đường tự do có thể khác khi mở trong ứng dụng khác. Giữ bản `.canvas` hoặc bản ZIP kho ghi chú để bảo toàn dữ liệu riêng của PageWise.

## Kiểm tra lại trên máy phát triển

- `npm run check` chạy TypeScript, ESLint và Vitest.
- `npm run build` tạo bản production. Chạy sau bước kiểm tra để tránh xung đột thư mục kiểu do Next.js tạo.
- `node scripts/smoke-notes-canvas.mjs` khởi động máy chủ cục bộ trên cổng tạm và chạy Edge không giao diện với tài khoản kiểm thử trong thư mục tạm. Có thể chọn kênh Chromium khác qua biến `PW_BROWSER_CHANNEL`.
- `node --import tsx scripts/bench-notes-canvas.ts` đo trung vị 11 lần quét nhóm và lọc vùng nhìn. Phép đo chỉ bao gồm xử lý dữ liệu trong Node.js. Tốc độ khung hình còn phụ thuộc trình duyệt, độ phức tạp của hình và thiết bị.
