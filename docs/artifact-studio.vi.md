# Dùng Artifact Studio trong AI chat

Mở **Artifacts** trong cuộc trò chuyện. Chọn mẫu để bắt đầu hoặc mở một tệp từ tin nhắn. Khi đã có một artifact đang mở, bấm **+** để tạo thêm.

## Giữ lại công việc

- Dấu **●** trong danh sách cho biết phiên bản nào còn thay đổi chưa lưu.
- Trong cùng phiên chat, bạn có thể đổi artifact, đóng rồi mở lại Studio hoặc ghim Studio vào cạnh khung đọc. Bản nháp được giữ trong bộ nhớ của phiên.
- **Lưu** hoặc **Ctrl+S** tạo một phiên bản mới. Hãy lưu trước khi chuyển cuộc trò chuyện, rời trang hoặc tải lại trình duyệt. Bản nháp và tiến độ ôn thẻ không được tự động ghi vào cơ sở dữ liệu.
- **Ctrl+Z** hoàn tác. **Ctrl+Shift+Z** hoặc **Ctrl+Y** làm lại. Trên macOS, dùng **⌘** thay cho **Ctrl**.
- Mở **Diff** để so sánh. Khi phiên bản hiện tại không có thay đổi chưa lưu, chọn phiên bản cũ và bấm **Dùng làm bản nháp**. Kiểm tra kết quả và bấm **Lưu** nếu muốn tạo phiên bản mới.
- Yêu cầu tinh chỉnh bằng AI sử dụng bản đang sửa. Với nội dung dài hơn 14.000 ký tự, lời nhắc chỉ kèm phần đầu. Hãy kiểm tra **Diff** trước khi sử dụng kết quả cho tài liệu dài.

## Những thao tác nên thử

| Nhóm | Thao tác |
| --- | --- |
| Markdown | Dùng **Mục lục** để chuyển mục. Chọn **Song song** rồi bôi đen văn bản để định dạng, chèn liên kết, bảng hoặc danh sách. |
| DOCX | Chọn văn bản để định dạng, đặt cấp tiêu đề, căn đoạn và tạo danh sách. Chèn bảng rồi đặt con trỏ vào bảng để thêm hoặc xóa hàng, cột. Dùng **Mục lục** để đi tới tiêu đề và nút kính lúp để tìm, thay thế. **PDF** mở hộp thoại in của trình duyệt. |
| XLSX | Kéo chọn vùng, đổi màu, căn lề, ngắt dòng, định dạng số hoặc cố định hàng đầu. Kéo mép phải tên cột để chỉnh độ rộng, nhấp đúp để tự căn. Nhấp đúp tên trang tính để đổi tên. Chọn vùng từ ô chứa công thức xuống dưới rồi nhấn **Ctrl+D**. Ví dụ `=B2*$C$1` trở thành `=B3*$C$1` ở hàng kế tiếp. |
| XLSX, CSV và TSV | Chọn ô đầu rồi dán bảng từ Excel. Dùng **Shift + nhấp** để chọn vùng, xem tổng và trung bình, hoặc sao chép các giá trị đã tính. **Enter** xuống hàng, **Tab** sang cột kế tiếp. |
| PPTX | Chọn chủ đề, bố cục hoặc tạo trang trắng. Kéo hình thu nhỏ để đổi thứ tự. Chọn đối tượng rồi nhấn **Enter** để sửa chữ. Thêm ghi chú cho từng trang. Khi trình chiếu, dùng **←** và **→** để chuyển trang, **Home** và **End** để đến đầu hoặc cuối, **Esc** để thoát. Ghi chú chỉ hiện khi xem trong trình biên tập. |
| Bảng trắng | Thêm thẻ, vẽ tay, chèn mũi tên hoặc hình khối. Dùng bàn tay để di chuyển khung nhìn. Bật **Bám lưới** để căn khi kéo. **Xếp lưới** sắp xếp các thẻ chưa khóa. |
| Biểu đồ | Chuyển giữa cột, đường và miền. Đổi màu, sắp xếp giảm dần hoặc sửa từng giá trị. Nút **SVG** xuất hình, nút tải chung lưu dữ liệu biểu đồ. |
| Thẻ học | Thêm và sửa hai mặt. Lật thẻ rồi chọn **1** nếu chưa nhớ hoặc **2** nếu đã nhớ. Sau khi chấm cả lượt, chọn ôn lại thẻ chưa nhớ. |
| HTML và React | Chọn **Song song** để vừa sửa vừa xem. Dùng menu **…** để thay kích thước khung hình hoặc mở Console. React cần tải thư viện từ CDN, nên chế độ ngoại tuyến sẽ không chạy bản xem trước React. |
| Thiết kế SVG | Bắt đầu với áp phích, banner, khung vuông hoặc khung trống. Chọn khổ có sẵn hoặc nhập kích thước riêng từ 100 đến 4.096 px mỗi chiều. Nút bảng màu thay màu dùng chung trên các lớp chưa khóa và màu HEX 6 chữ số của nền SVG. Xuất SVG để sửa tiếp hoặc PNG để chia sẻ. |
| SVG, Mermaid và LaTeX | Dùng **Song song** để sửa nguồn cạnh bản vẽ hoặc công thức. Với LaTeX, chọn biểu thức trước khi chèn phân số, căn hay tích phân. |
| Mã nguồn và dữ liệu | Dùng thanh công cụ để tìm và thay thế, ngắt dòng hoặc đến một dòng cụ thể. JSON có tìm kiếm theo khóa và giá trị, định dạng và thu gọn. XML và YAML có bộ lọc dòng. |
| Lịch ICS | Lọc theo ngày, tên hoặc địa điểm. Bấm bút chì để cập nhật tên, địa điểm hoặc mô tả. Dùng ô ngày và tên để thêm sự kiện cả ngày. |
| Tệp đính kèm | PDF có ô chuyển trang, căn vừa chiều rộng và tìm trong trang hiện tại. Ảnh có xoay và thu phóng. Với âm thanh, chọn A rồi B khi phát để lặp lại một đoạn. ZIP có tìm theo đường dẫn hoặc nội dung văn bản đã trích xuất. |

## Chỉnh đối tượng trên slide, bảng trắng và thiết kế

- Nhấp vào đối tượng hoặc chọn từ danh sách lớp. Kéo để di chuyển, kéo góc dưới bên phải để đổi kích thước. Giữ **Shift** khi đổi kích thước để giữ tỷ lệ.
- Nhấp đúp để sửa chữ. Dùng **Ctrl+Enter** để đóng ô sửa. Dùng các phím mũi tên để dịch một đơn vị hoặc giữ **Shift** để dịch mười đơn vị. **Ctrl+D** nhân bản, **Delete** xóa đối tượng.
- Mở **Thuộc tính** để nhập vị trí và kích thước, xoay, chỉnh độ mờ, nét viền và bo góc. Dùng nút khóa để tránh di chuyển nhầm.
- Thiết kế do Studio tạo giữ thông tin lớp trong SVG. Khi mở SVG ngoài, Studio giữ hình gốc làm nền để bạn thêm đối tượng phía trên. Dùng trình sửa mã để sửa chi tiết hình gốc.

## Giới hạn khi xuất

**CSV** xuất trang tính đang chọn. Thao tác lọc và sắp xếp trên màn hình không đổi thứ tự lưu của bảng. Một lần dán hỗ trợ tối đa 1.000 hàng và 256 cột.

**XLSX** xuất tối đa 20 trang tính, mỗi trang 10.000 hàng và 100 cột. **PPTX** xuất tối đa 60 trang chiếu. Nếu vượt giới hạn, hãy chia dữ liệu thành các tệp nhỏ hơn.

Trình tính hỗ trợ số học, tham chiếu trong trang tính, SUM, AVERAGE, MIN, MAX, COUNT, PRODUCT, MEDIAN, ABS và ROUND. Công thức ngoài nhóm hỗ trợ có thể hiện lỗi trong bản xem trước. Hãy mở tệp XLSX bằng Excel để tính lại.

Trang chiếu chỉnh bằng lớp được xuất thành các hình khối và hộp văn bản PowerPoint. Khi nhập bài trình bày từ phần mềm khác, Studio chủ yếu đọc chữ và ghi chú. Giới hạn mỗi khung là 250 đối tượng.

Bản Office đã sửa được dựng lại từ dữ liệu Studio hỗ trợ. Hãy giữ tệp gốc nếu cần bảo toàn định dạng nâng cao, hình nhúng hoặc macro. Với ZIP, Studio chỉ hiển thị nội dung các tệp văn bản được hỗ trợ có kích thước tối đa 150.000 byte trong 120 mục đầu theo tên.
