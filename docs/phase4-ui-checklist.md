# Kiểm thử thủ công Đợt 4 (UI/runtime)

Dự án chưa có Playwright/RTL trong dependency, nên các luồng trình duyệt dưới đây được kiểm tra thủ công. Phần logic phía server/contract đã có test tự động trong `tests/phase4-runtime.test.ts` và các test hiện có.

## 1. Tìm kiếm trong PDF
1. Mở một tài liệu PDF, nhấn `Ctrl/Cmd+F`, nhập một từ có trong tài liệu.
2. **Kỳ vọng:** hiện số kết quả và trang hiện tại; Enter/Shift+Enter chuyển trang; không còn lỗi HTTP 405.
3. Nhấn zoom `+`/`-` sau khi đã nhảy tới kết quả.
4. **Kỳ vọng:** không tự nhảy lại trang cũ và không gửi lại truy vấn tìm kiếm.

## 2. Quick Note lần đầu (Alt+N / nút Quick Note)
1. Tải lại trang reader (chưa từng mở tab Notes trong phiên).
2. Nhấn `Alt+N` hoặc nút Quick Note trên một trang.
3. **Kỳ vọng:** tab Notes mở ra và editor ghi chú mới xuất hiện ngay, gắn đúng unit hiện tại.

## 3. Nhảy trang rồi zoom
1. Từ TOC/citation, nhảy tới một trang bất kỳ (không phải trang 1).
2. Đợi hiệu ứng flash kết thúc, sau đó zoom `+`/`-`.
3. **Kỳ vọng:** vị trí cuộn không bị kéo ngược về request điều hướng cũ.

## 4. Phát lại cùng một citation
1. Nhấn cùng một citation/đoạn trích liên tiếp hai lần.
2. **Kỳ vọng:** hiệu ứng flash đoạn văn phát lại ở lần thứ hai (không bị bỏ qua vì trùng snippet).

## 5. Bỏ chọn toàn bộ tài liệu trong môn học
1. Vào một khóa học, bỏ chọn tất cả tài liệu ở thanh chọn phạm vi.
2. Gửi chat hoặc bấm tạo đề thi.
3. **Kỳ vọng:** hiện thông báo yêu cầu chọn ít nhất một tài liệu; không gửi request và không âm thầm dùng toàn bộ tài liệu.
4. Chọn lại ít nhất một tài liệu; chat/tạo đề hoạt động bình thường.

## 6. Stop rồi gửi tiếp (chat)
1. Gửi một tin nhắn, nhấn Stop khi đang stream.
2. Gửi ngay tin nhắn mới.
3. **Kỳ vọng:** request mới vẫn hiển thị trạng thái streaming đúng; nút Send/Stop không bị reset sai; câu trả lời cũ không bị xoá nếu regenerate thất bại.
4. Với Course Chat: rời tab giữa lúc stream; không có lỗi unhandled và không còn spinner treo khi stream trả về rỗng.

## 7. Giữ range Quiz/Flashcards khi cuộn
1. Ở tab Quiz hoặc Flashcards, chọn scope `range` và đặt ví dụ `5 → 7`.
2. Cuộn reader sang unit khác (currentUnit đổi).
3. **Kỳ vọng:** range vẫn là `5 → 7`; khi tạo quiz/flashcard dùng đúng range đã chọn.

## 8. Highlight HTML qua thẻ inline
1. Mở tài liệu HTML/EPUB có đoạn chứa thẻ in đậm/nghiêng/link.
2. Bôi đen đoạn văn bản cắt qua nhiều thẻ inline và tạo highlight.
3. **Kỳ vọng:** highlight hiển thị đúng toàn bộ đoạn, kể cả sau khi tải lại.

## 9. Kéo chọn vùng (vision / area highlight)
1. Chọn chế độ kéo vùng, kéo nhanh một vùng trên trang PDF rồi thả.
2. **Kỳ vọng:** vùng được tạo đúng theo vị trí thả chuột cuối cùng, không bị lệch về kích thước cũ.

## 10. Upload nhiều file có lỗi giữa chừng
1. Chọn nhiều file, trong đó có một file không hợp lệ.
2. **Kỳ vọng:** hiện lỗi nhưng thư viện vẫn refresh và các file đã upload thành công xuất hiện ngay.
