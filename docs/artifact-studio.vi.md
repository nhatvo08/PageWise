# Dùng Artifact Studio trong AI chat

Mở **Artifacts** trong cuộc trò chuyện. Mỗi loại đang dùng có một tab. Chọn tệp và phiên bản trong danh sách dưới tab. Số bên cạnh tên tab đếm tệp, mỗi tệp chỉ tính một lần dù có nhiều phiên bản.

- Bấm **+** để mở màn hình chọn mẫu. Bấm tab cũ để quay lại bản đang sửa.
- Dấu **×** trên tab chỉ ẩn nhóm tệp. Dùng mũi tên xuống ở cuối thanh tab để mở lại tệp hoặc phiên bản bất kỳ. Khi thanh tab có tiêu điểm, dùng **←**, **→**, **Home** và **End** để chuyển nhóm.

## Giữ lại công việc

- Dấu **●** trong danh sách cho biết phiên bản nào còn thay đổi chưa lưu.
- Trong cùng phiên chat, bạn có thể đổi artifact, đóng rồi mở lại Studio hoặc ghim Studio vào cạnh khung đọc. Bản nháp được giữ trong bộ nhớ của phiên.
- **Lưu** hoặc **Ctrl+S** tạo một phiên bản mới. Hãy lưu trước khi chuyển cuộc trò chuyện, rời trang hoặc tải lại trình duyệt. Bản nháp và tiến độ ôn thẻ không được tự động ghi vào cơ sở dữ liệu.
- **Ctrl+Z** hoàn tác. **Ctrl+Shift+Z** hoặc **Ctrl+Y** làm lại. Trên macOS, dùng **⌘** thay cho **Ctrl**.
- Mở **Diff** để so sánh. Khi phiên bản hiện tại không có thay đổi chưa lưu, chọn phiên bản cũ và bấm **Dùng làm bản nháp**. Kiểm tra kết quả và bấm **Lưu** nếu muốn tạo phiên bản mới.
- Khi tinh chỉnh bằng AI, Studio gửi bản đang sửa nếu nguồn sau khi rút gọn không quá 14.000 ký tự. Với bản nháp dài hơn, hãy lưu trước. AI có thể đọc từng phần của phiên bản mới nhất đã lưu trong cuộc trò chuyện. Kiểm tra **Diff** trước khi dùng kết quả.

## Tạo, sửa và xuất bằng chat

Trong chat độc lập hoặc khung đọc, dùng `/artifact` để yêu cầu một bản có thể chỉnh sửa và `/export` để yêu cầu tệp tải về. Bạn cũng có thể viết yêu cầu bằng lời thường. Ví dụ, hãy thử lần lượt ba tin nhắn sau.

1. `/artifact Tạo bảng tính Theo dõi giờ học. Thứ hai 2 giờ, thứ ba 3 giờ. Thêm dòng tổng bằng công thức và cố định hàng tiêu đề.`
2. `Trong bảng Theo dõi giờ học, đổi thứ ba thành 4 giờ. Giữ nguyên công thức và định dạng.`
3. `/export Xuất bản mới nhất của bảng Theo dõi giờ học thành gio-hoc.xlsx.`

Với model hỗ trợ gọi công cụ, `read_artifact` liệt kê hoặc đọc nguồn theo từng đoạn. `write_artifact` tạo bản mới hoặc thay các đoạn khớp duy nhất, rồi kiểm tra cấu trúc trước khi hiển thị thẻ Studio. `create_artifact_file` có thể xuất trực tiếp theo mã artifact với định dạng tương ứng. Giới hạn nguồn cho thao tác ghi là 300.000 ký tự. Nếu model không có công cụ, AI có thể gửi khối mã để bạn mở và tải trong Studio.

## Những thao tác nên thử

| Nhóm | Thao tác |
| --- | --- |
| Markdown | Dùng **Mục lục** để chuyển mục. Chọn **Song song** rồi bôi đen văn bản để định dạng, chèn liên kết, bảng hoặc danh sách. |
| DOCX | Chọn văn bản để định dạng, đặt cấp tiêu đề, căn đoạn và tạo danh sách. Chèn bảng rồi đặt con trỏ vào bảng để thêm hoặc xóa hàng, cột. Dùng **Mục lục** để đi tới tiêu đề và nút kính lúp để tìm, thay thế. **PDF** mở hộp thoại in của trình duyệt. |
| XLSX | Kéo chọn vùng, đổi màu, căn lề, ngắt dòng, định dạng số hoặc cố định hàng đầu. Kéo mép phải tên cột để chỉnh độ rộng, nhấp đúp để tự căn. Nhấp đúp tên trang tính để đổi tên. Chọn vùng từ ô chứa công thức xuống dưới rồi nhấn **Ctrl+D**. Ví dụ `=B2*$C$1` trở thành `=B3*$C$1` ở hàng kế tiếp. |
| XLSX, CSV và TSV | Chọn ô đầu rồi dán bảng từ Excel. Dùng **Shift + nhấp** để chọn vùng, xem tổng và trung bình, hoặc sao chép các giá trị đã tính. **Enter** xuống hàng, **Tab** sang cột kế tiếp. |
| PPTX | Chọn chủ đề, bố cục hoặc tạo trang trắng. Kéo hình thu nhỏ để đổi thứ tự. Chọn đối tượng rồi nhấn **Enter** để sửa chữ. Thêm ghi chú cho từng trang. Khi trình chiếu, dùng **←** và **→** để chuyển trang, **Home** và **End** để đến đầu hoặc cuối, **Esc** để thoát. Ghi chú chỉ hiện khi xem trong trình biên tập. |
| Bảng trắng | Thêm thẻ, vẽ tay, chèn mũi tên hoặc hình khối. Dùng bàn tay để di chuyển khung nhìn. Bật **Bám lưới** để căn khi kéo. **Xếp lưới** sắp xếp các thẻ chưa khóa. |
| Biểu đồ | Chọn cột, thanh ngang, cột chồng, đường, miền, tròn, vành khuyên, radar hoặc bản đồ nhiệt. Mở bảng dữ liệu để thêm hàng và chuỗi. **Thuộc tính** cho phép ghi đơn vị, nguồn, phụ đề, hiện nhãn và thêm đường mục tiêu trên biểu đồ có trục. Xuất hình bằng **SVG** hoặc **PNG**. Nút tải chung lưu tệp .chart.json. |
| Thẻ học | Thêm và sửa hai mặt. Lật thẻ rồi chọn **1** nếu chưa nhớ hoặc **2** nếu đã nhớ. Sau khi chấm cả lượt, chọn ôn lại thẻ chưa nhớ. |
| HTML và React | Chọn **Song song** để vừa sửa vừa xem. Dùng menu **…** để thay kích thước khung hình hoặc mở Console. React cần tải thư viện từ CDN, nên chế độ ngoại tuyến sẽ không chạy bản xem trước React. |
| Thiết kế SVG | Chọn áp phích, banner, khung vuông, tin dọc, bìa sách, trích dẫn, quy trình hoặc khung trống. Đổi kích thước, chèn ảnh, biểu đồ hoặc đổi bảng màu. Giữ Shift khi chọn nhiều lớp để căn hàng, phân bố đều, sao chép và di chuyển cùng lúc. Dùng **Vừa khung chữ** khi Studio phát hiện chữ có thể tràn. Xuất SVG để sửa tiếp hoặc PNG để chia sẻ. |
| SVG, Mermaid và LaTeX | Dùng **Song song** để sửa nguồn cạnh bản vẽ hoặc công thức. Với LaTeX, chọn biểu thức trước khi chèn phân số, căn hay tích phân. |
| Mã nguồn và dữ liệu | Dùng thanh công cụ để tìm và thay thế, ngắt dòng hoặc đến một dòng cụ thể. JSON có tìm kiếm theo khóa và giá trị, định dạng và thu gọn. XML và YAML có bộ lọc dòng. |
| Lịch ICS | Lọc theo ngày, tên hoặc địa điểm. Bấm bút chì để cập nhật tên, địa điểm hoặc mô tả. Dùng ô ngày và tên để thêm sự kiện cả ngày. |
| Tệp đính kèm | PDF có ô chuyển trang, căn vừa chiều rộng và tìm trong trang hiện tại. Ảnh có xoay và thu phóng. Với âm thanh, chọn A rồi B khi phát để lặp lại một đoạn. ZIP có tìm theo đường dẫn hoặc nội dung văn bản đã trích xuất. |

## Nhờ AI tạo thiết kế và biểu đồ

Trong **Biểu đồ**, bạn cũng có thể mở bảng dữ liệu và chọn **Dán bảng** để dùng dữ liệu Excel hoặc CSV. Hàng đầu chứa tên các chuỗi, cột đầu chứa nhãn. Dùng dấu chấm thập phân. Kiểm tra số hàng và số chuỗi trước khi bấm **Thay dữ liệu biểu đồ**.

- Thử yêu cầu “Tạo infographic ba bước ôn bài, nền sáng, từng lớp chỉnh được”. AI có thể trả về khối `design` chứa JSON với `width`, `height`, `background` và `layers`. Studio chuyển khối hợp lệ thành SVG nhiều lớp. Nếu dữ liệu sai, mã JSON vẫn có thể mở để sửa.
- Thử yêu cầu “So sánh giờ đọc và luyện tập theo tuần bằng biểu đồ cột chồng từ bảng này”. Khối `chart` dùng `labels` và `values` cho chuỗi đầu, `series` cho các chuỗi bổ sung. Tối đa 8 chuỗi và 100 nhãn. Sắp xếp theo chuỗi đầu sẽ di chuyển cả hàng. Biểu đồ tròn và vành khuyên dùng một chuỗi có tối đa 12 số không âm, tổng dương. Radar dùng 3–12 tiêu chí không âm cùng thang đo.

## Chỉnh đối tượng trên slide, bảng trắng và thiết kế

- Nhấp vào đối tượng hoặc chọn từ danh sách lớp. Kéo để di chuyển, kéo góc dưới bên phải để đổi kích thước. Giữ **Shift** khi đổi kích thước để giữ tỷ lệ.
- Nhấp đúp để sửa chữ. Dùng **Ctrl+Enter** để đóng ô sửa. Dùng các phím mũi tên để dịch một đơn vị hoặc giữ **Shift** để dịch mười đơn vị. **Ctrl+D** nhân bản, **Delete** xóa đối tượng.
- Mở **Thuộc tính** để nhập vị trí và kích thước, xoay, chỉnh độ mờ, nét viền và bo góc. Dùng nút khóa để tránh di chuyển nhầm.
- Thiết kế do Studio tạo giữ thông tin lớp trong SVG. Khi mở SVG ngoài, Studio giữ hình gốc làm nền để bạn thêm đối tượng phía trên. Dùng trình sửa mã để sửa chi tiết hình gốc.

## Làm việc với tệp Office

### Chèn biểu đồ

- **XLSX**. Chọn cả hàng tiêu đề, cột nhãn và các cột số liền nhau rồi nhấn **Chèn biểu đồ**. Ví dụ, chọn A1:C5 với ba cột Quý, Doanh thu và Chi phí. Sửa ô B2 để kiểm tra đường hoặc cột tương ứng. Muốn đổi nguồn, chọn biểu đồ, chọn vùng mới rồi bấm **Dùng vùng đang chọn**. Xóa bộ lọc và sắp xếp trước khi chọn.
- **DOCX và PPTX**. Nhấn **Chèn biểu đồ**. Có thể dán cả bảng từ Excel vào ô dữ liệu hoặc dùng Tab để ngăn cột và Enter để ngăn hàng. Dữ liệu mẫu chỉ dùng để bắt đầu. Thay bằng số liệu của bạn trước khi xuất.
- Chọn kiểu cột, thanh ngang, đường, miền hoặc tròn. Có thể đổi tiêu đề, màu chuỗi đầu, bật chú giải và nhãn dữ liệu. Bấm **Áp dụng**. Muốn sửa lại, nhấp vào biểu đồ rồi chọn **Chỉnh đối tượng**.
- Mỗi biểu đồ hỗ trợ tối đa 200 hàng dữ liệu và 6 chuỗi số. Biểu đồ tròn dùng chuỗi đầu tiên. Với biểu đồ nhiều điểm, khung xem trước tự lược bớt nhãn. Tệp Office chứa biểu đồ có thể chỉnh sửa. Trong Word và PowerPoint, dùng lệnh **Edit Data** trên biểu đồ để truy cập bảng tính nhúng.
- Trên trang tính, kéo đối tượng để chuyển ô neo, hoặc chọn ô đích rồi nhấn nút di chuyển có địa chỉ ô. Nút con mắt giúp ẩn tạm các đối tượng để sửa các ô bên dưới. Mỗi trang tính hỗ trợ tối đa 40 đối tượng.

### Chèn và chỉnh ảnh

- Chọn **Chèn ảnh**, mở tệp PNG, JPEG hoặc WebP. Chỉnh văn bản thay thế, chiều rộng và chiều cao. **Giữ tỷ lệ** giúp ảnh không méo. Chọn **Thay ảnh** để giữ chiều rộng và văn bản thay thế. Khi giữ tỷ lệ, chiều cao sẽ điều chỉnh theo ảnh mới.
- **Cắt ảnh** cho phép thu hẹp từng cạnh theo phần trăm. Vùng tối sẽ bị bỏ khi bấm **Áp dụng**. Dùng **Đặt lại vùng cắt** trước khi áp dụng hoặc hoàn tác sau đó. Ảnh xuất chỉ chứa vùng đã giữ.
- Ảnh chèn từ máy tối đa 15 MB và 40 triệu điểm ảnh, được tối ưu xuống tối đa 1.920 px mỗi cạnh. Ảnh WebP được chuyển sang PNG. Bản chỉnh sửa Office có giới hạn 6 triệu ký tự bao gồm dữ liệu ảnh. Khi nhập tài liệu, ảnh PNG hoặc JPEG lớn hơn khoảng 3 MB mỗi ảnh hoặc định dạng ảnh khác có thể không được nhập.
- Trong Word, ảnh và biểu đồ là khối giữa các đoạn văn. Trong PowerPoint, ảnh và biểu đồ nằm ở các lớp riêng. Có thể đổi vị trí, kích thước và thứ tự lớp. Ảnh còn có thể xoay hoặc chỉnh độ mờ. Nếu trang quá chật, bạn có thể cần kéo đối tượng sang một vị trí khác.

### Định dạng

- Excel hỗ trợ chọn phông chữ, căn dọc, tiền đồng **VND** và từ 0 đến 6 chữ số thập phân.
- Word hỗ trợ chỉ số trên, chỉ số dưới và đặt màu nền từng ô bảng.
- PowerPoint hỗ trợ chữ nghiêng và gạch chân khi sửa chữ trên đối tượng.

### XLSX

- Chọn một ô rồi mở **Hàng và cột** để chèn hàng phía trên, chèn cột bên trái hoặc xóa cột. Nút thùng rác cuối hàng xóa hàng đó. Tham chiếu A1 trong các trang tính được cập nhật cùng với kiểu ô và độ rộng cột. Nếu xóa ô được tham chiếu trực tiếp, công thức sẽ báo `#REF!`.
- Chọn vùng có ô mẫu ở bên trái rồi nhấn **Ctrl+R** để điền sang phải. **Ctrl+D** điền xuống. Ký hiệu `$` giữ cố định cột hoặc hàng khi sao chép công thức.
- Chọn vùng, mở **Định dạng có điều kiện**, chọn phép so sánh lớn hơn, nhỏ hơn hoặc bằng, nhập ngưỡng, chọn màu rồi bấm **Áp dụng**. Mỗi ô có một quy tắc. Màu thay đổi khi kết quả tính đổi. Chọn **Xóa quy tắc** để trở về màu nền ban đầu.
- Ví dụ với trang **Bán hàng** có cột A là mặt hàng và cột B là doanh thu, nhập `=SUMIF('Bán hàng'!A2:A50,"Trà",'Bán hàng'!B2:B50)` ở trang tổng hợp. Dùng `=IFERROR(VLOOKUP(A2,'Bảng giá'!A2:B50,2,FALSE),"Chưa có giá")` để tra giá chính xác.
- Dùng dấu phẩy để ngăn cách đối số và dấu chấm cho phần thập phân. Tên trang có khoảng trắng cần đặt trong dấu nháy đơn. Công thức có thể kết hợp tham chiếu, dấu so sánh, phép nối chuỗi `&`, lũy thừa và phần trăm.

### DOCX

- Trong **Dàn trang**, chọn A4 hoặc Letter, hướng dọc hoặc ngang và lề. Nhập đầu trang, chân trang và bật đánh số trang nếu cần. Thiết lập giấy áp dụng cho cả tài liệu.
- Chọn đoạn để chỉnh giãn dòng, khoảng cách sau đoạn hoặc thụt lề. **Ctrl+Enter** chèn ngắt trang. Đường đứt nét thể hiện vị trí ngắt thủ công. Khung soạn thảo hiển thị văn bản liên tục. Xem trước khi in để kiểm tra phân trang thực tế. Việc in đầu và chân trang qua PDF phụ thuộc trình duyệt.
- Kéo chọn các ô liền nhau để **Gộp ô**, chọn ô đã gộp để **Tách ô**. Nút **Hàng tiêu đề** bật hoặc tắt hàng đầu của bảng.
- **Ctrl+F** hoặc **Ctrl+H** mở thanh tìm kiếm. Bật **Aa** khi cần phân biệt hoa thường. Chọn kết quả rồi bấm **Thay thế** hoặc dùng **Thay thế tất cả**. Tìm kiếm vẫn nhận ra cụm từ trải qua nhiều kiểu chữ trong cùng đoạn.

### PPTX

- Giữ **Shift** khi nhấp từng đối tượng để thêm vào hoặc bỏ khỏi vùng chọn. **Ctrl+A** trong vùng vẽ chọn tất cả đối tượng chưa khóa. Kéo hoặc dùng phím mũi tên để di chuyển cả nhóm. Menu **Căn chỉnh** căn các cạnh hoặc tâm, và giãn đều từ ba đối tượng trở lên.
- Dùng nút sao chép đối tượng, chuyển trang rồi bấm nút dán. Khi vùng vẽ có tiêu điểm, dùng **Ctrl+C**, **Ctrl+V** hoặc **Ctrl+D** để sao chép, dán hoặc nhân bản. Bộ nhớ sao chép dùng trong bài đang mở.
- Chọn hiệu ứng **Mờ dần**, **Đẩy** hoặc **Quét** cho trang hiện tại. **Áp dụng mọi trang** sao chép hiệu ứng sang toàn bộ bài. Bật **Ẩn khi trình chiếu** để giữ trang trong bài nhưng bỏ qua khi trình bày. Có thể trình chiếu từ đầu hoặc từ trang đang chọn. Trình duyệt tôn trọng tùy chọn giảm chuyển động của hệ điều hành.

## Giới hạn khi xuất

**CSV** xuất trang tính đang chọn. Thao tác lọc và sắp xếp trên màn hình không đổi thứ tự lưu của bảng. Một lần dán hỗ trợ tối đa 1.000 hàng và 256 cột.

**XLSX** xuất tối đa 20 trang tính, mỗi trang 10.000 hàng và 100 cột. **PPTX** xuất tối đa 60 trang chiếu. Nếu vượt giới hạn, hãy chia dữ liệu thành các tệp nhỏ hơn.

Trình tính hỗ trợ SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, PRODUCT, MEDIAN, ABS, ROUND, IF, IFERROR, AND, OR, NOT, SUMIF, COUNTIF, AVERAGEIF, VLOOKUP, LEN, TRIM, LOWER, UPPER, CONCAT và CONCATENATE. Các hàm điều kiện dùng tiêu chí đơn và chưa hỗ trợ ký tự đại diện. Vùng tính tối đa một triệu ô. Công thức ngoài nhóm hỗ trợ có thể hiện lỗi trong bản xem trước. Hãy mở tệp XLSX bằng Excel để tính lại.

Trang chiếu chỉnh bằng lớp được xuất thành các hình khối và hộp văn bản PowerPoint. Khi nhập từ phần mềm khác, Studio đọc thứ tự trang, ghi chú và các hình cơ bản có tọa độ rõ ràng. Với bố cục kế thừa, nhóm hình phức tạp, bảng hoặc biểu đồ không được hỗ trợ, Studio có thể chỉ lấy chữ và ghi chú. Giới hạn mỗi khung là 250 đối tượng.

Bản Office đã sửa được dựng lại từ dữ liệu Studio hỗ trợ. Hãy giữ tệp gốc nếu cần bảo toàn định dạng đặc biệt, ảnh liên kết ngoài, đồ họa phức tạp hoặc macro. Với ZIP, Studio chỉ hiển thị nội dung các tệp văn bản được hỗ trợ có kích thước tối đa 150.000 byte trong 120 mục đầu theo tên.
