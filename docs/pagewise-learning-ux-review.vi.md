# PageWise · Rà soát trải nghiệm và chất lượng học tập

Ngày 16/12/2026 · Bản làm việc trên nhánh `main`, bao gồm thay đổi chưa commit.

> **Cập nhật sau triển khai đợt 1.** Các ca tái hiện và số dòng trong mục 1–5 mô tả phiên bản trước khi sửa. [Mục 6](#6-kiểm-tra-lại-đợt-1) ghi nhận hành vi mới và giới hạn còn lại.

**Ưu tiên sửa cách phản hồi cho người học.** PageWise đã có đủ công cụ để đọc, tự giải thích, kiểm tra, lưu câu sai và ôn cách quãng. Tuy nhiên, cùng một buổi học có thể cho ra ba thông điệp khác nhau ở Quiz, Coach và Thẻ nhớ. Nếu chỉ chọn một đợt phát triển, hãy làm cho kết quả chấm, lịch ôn và kế hoạch hôm nay nhất quán.

## Phạm vi và cách đọc kết quả

- Rà soát kiến trúc và các luồng chính từ nhập tài liệu, Reader, ghi chú, Mindmap, Chat và tìm kiếm đến Quiz, FSRS, Coach, Môn học, cài đặt, điều hướng và kiểm thử. Phân tích sâu nhất ở những đoạn chuyển dữ liệu giữa các tính năng.
- `npm run check` đạt TypeScript, ESLint và 197/197 kiểm thử trong 38 tệp. `npm run build` thành công trên bản sao cùng ổ đĩa với dự án. Bản sao đầu tiên nằm khác ổ với thư viện phụ thuộc khiến Webpack không tìm thấy phông KaTeX. Lỗi này hết khi đặt bản sao cùng ổ.
- Chạy thêm hai kịch bản Vitest tạm với SQLite riêng, gọi `resetDbForTests()` trước và sau mỗi ca. Dùng tài liệu Markdown bốn mục về cấu trúc dữ liệu và bộ câu hỏi dựng sẵn để thử lỗi chấm khi chưa cấu hình AI. Kiểm tra trình duyệt với bản production ở 390 × 844 và 1366 × 768. Không dùng dữ liệu cá nhân hay gọi mô hình bên ngoài.
- **Tái hiện** nghĩa là đã thấy qua giao diện hoặc khi chạy hàm xử lý. **Đọc mã** là phát hiện từ cách triển khai. Các đề xuất và tiêu chí nghiệm thu cần được kiểm chứng khi phát triển. Chưa đo hiệu quả học dài hạn, độ chính xác của từng mô hình, hiệu năng trên thiết bị thật hay thử thủ công mọi định dạng.

## 1. Những việc nên sửa trước

### 1.1. Phân biệt câu sai với câu chưa chấm được

**Tái hiện qua dịch vụ và giao diện.** Trả lời đúng một câu trắc nghiệm và điền câu tự luận khi chưa có AI. Quiz hiển thị **1/2**, đánh dấu đỏ **0/1** và cho phép “Tạo Flashcard từ câu sai” ngay trên câu chưa chấm. Tính năng lưu hàng loạt đã loại trường hợp này. Trước khi ôn thẻ, Coach báo **100%**, độ phủ **1/4 mục**, xếp mục vừa kiểm tra là “Vững chắc” dựa vào đúng một câu đã chấm.

**Tái hiện riêng khi làm lại.** Với một câu tự luận, lần đầu bỏ trống được chấm sai. Lần sau có đáp án nhưng chấm thất bại, số mục yếu và số mục đã kiểm tra đều giảm từ 1 về 0. Dữ liệu cũ còn trong lịch sử. Báo cáo chỉ lấy lần làm gần nhất của mỗi quiz rồi bỏ qua câu bị lỗi.

**Đề xuất** hiển thị “Đúng 1/1 câu đã chấm · 1 câu chờ chấm”, dùng trạng thái trung tính và tắt mọi thao tác coi câu đó là lỗi kiến thức. “Chấm lại AI” chỉ gửi lại câu còn thiếu, giữ nguyên câu trả lời và các điểm hợp lệ. Coach dùng kết quả hợp lệ gần nhất **theo từng câu** và hiển thị thời điểm nếu phải dùng kết quả cũ.

**Nghiệm thu** bao phủ bài chấm được một phần, lỗi toàn bộ, bỏ trống, thử chấm lại và làm lại thực sự. Lỗi kỹ thuật không được tạo hoặc xóa điểm yếu. Khi chưa có câu nào được chấm, hiển thị “Chưa có điểm”.

Mã liên quan tại [dịch vụ Quiz](../src/features/quiz/service.ts#L749), [thẻ câu hỏi](../src/features/quiz/components/QuizQuestionCard.tsx#L213), [nút chấm lại](../src/features/quiz/components/QuizPanel.tsx#L446) và [cách chọn kết quả cho Coach](../src/lib/learning/mastery.ts#L175).

### 1.2. Tôn trọng giờ hẹn FSRS và hạn mức người học

**Tái hiện.** Tạo 4 thẻ mới, hạn mức 1, học xong 1 thẻ. Thư viện và Coach còn 3 thẻ đến hạn. Chọn “Bắt đầu ôn tập” lại thấy 0 và thông báo đã hoàn thành tất cả. Trong chế độ ôn một tay, chọn “Quên 1m” khi chỉ còn một thẻ khiến chính thẻ đó xuất hiện lại ngay. Dịch vụ đã đặt lịch sau 60 giây nhưng giao diện thêm thẳng thẻ vào cuối hàng.

**Đề xuất** dùng chung phép tính số thẻ có thể học ngay trên Thư viện, Môn học, Coach và phiên ôn. Giữ riêng tổng thẻ đến hạn. Sau mỗi lượt chấm hoặc hoàn tác, cập nhật số liệu và hẹn làm mới khi đến `dueAt`. Nếu muốn luyện sớm, cho người học chủ động chọn.

**Nghiệm thu** với dữ liệu trên, cả bốn nơi giải thích được “Đã học 1/1 thẻ mới · còn 3 thẻ chờ hạn mức”. Kiểm thử bằng đồng hồ giả ở giây 0, 59 và 60, cả khi chuyển tab rồi quay lại. Nếu hết hạn mức thẻ ôn cũ, nút học thêm phải tăng đúng loại hạn mức.

Mã liên quan tại [hàng ôn phía trình duyệt](../src/features/flashcards/hooks/useFlashcardReview.ts#L75), [chính sách FSRS](../src/features/flashcards/fsrs-policy.ts#L160), [đếm thẻ ở Thư viện](../src/app/api/documents/route.ts#L47) và [ôn trên điện thoại](../src/features/flashcards/components/MobileReviewDeck.tsx#L215).

### 1.3. Để kế hoạch hôm nay vừa thời gian và đúng nhu cầu

**Tái hiện.** Khi cài 5 phút, Thư viện nhận 5 nhưng Coach lấy 10. Một ca đặt 10 phút sinh kế hoạch **18 phút** gồm ôn thẻ 3 phút, vá lỗ hổng 8 phút và quiz mới 7 phút. Trên màn hình thử cũng xuất hiện “~13 / 10 phút”. Hiện mỗi tài liệu lập kế hoạch riêng từ toàn bộ mục tiêu ngày.

**Đọc mã và kiểm tra giao diện.** Nút “Quiz vá lỗ hổng” theo mục chuyển sang bài vận dụng thông thường của mục đó. Chủ đề sai hiện trên thẻ kế hoạch chưa đi vào phần mô tả lỗi cho AI. Nút tổng hợp riêng có dùng phạm vi lỗi sai. Khi chưa có AI, nút bắt đầu vẫn dẫn đến thông báo tiếng Anh trên giao diện Việt.

**Đề xuất** dùng chung giới hạn 5–480 phút, trừ thời gian học hợp lệ trong ngày một lần, chỉ đưa việc vừa thời gian còn lại vào phần chính. Chuyển phần dư sang “Nếu còn thời gian”. Truyền đúng mục và lỗi cần kiểm tra. Khi chưa có AI, ưu tiên bài đã lưu, thẻ thủ công hoặc tự giải thích.

**Nghiệm thu** thử 5, 10, 30, 480 phút, hai tài liệu, đã đạt mục tiêu và chưa có AI. Tổng thời lượng chính không vượt số phút còn lại. Câu luyện tiếp phải nhắm vào lỗi được nêu trên nút bắt đầu.

Đối chiếu [cài đặt](../src/app/api/settings/app/route.ts#L9), [cách lập kế hoạch](../src/lib/learning/mastery.ts#L472), [thao tác trong kế hoạch](../src/features/coach/components/StudyPlanCard.tsx#L48), [phạm vi Quiz](../src/features/workspace/workspace-store.tsx#L492) và [ngữ cảnh lỗi sai](../src/features/quiz/service.ts#L341).

### 1.4. Giữ bài đang làm trong Môn học

**Đọc mã.** Đề, đáp án, trạng thái nộp và hội thoại liên tài liệu nằm trong trạng thái React của từng tab. Khi chuyển tab, trang gỡ thành phần cũ. Tạo đề mới còn xóa đáp án trước khi biết yêu cầu có thành công. Nút nộp hiện bật đáp án mẫu, kiểm tra trắc nghiệm tại chỗ và chưa lưu lần làm vào lịch sử tiến độ.

**Đề xuất** giữ bản nháp theo môn và phiên, tự lưu cục bộ, chỉ thay đề khi đã tạo thành công. Lưu kết quả theo tài liệu và mục nguồn, phân biệt tự luận tự đối chiếu với câu đã chấm. Cho phép xem lại câu sai sau khi nộp.

**Nghiệm thu** chuyển Đề thi → Hỏi đáp → Đề thi, mở nguồn rồi quay lại, tải lại trang, thử tạo đề khi mất kết nối. Nội dung đã nhập phải còn nguyên. Nộp lại cùng một phiên không ghi trùng.

Xem [trang môn học](../src/app/courses/%5Bid%5D/page.tsx#L278), [đề thi](../src/features/courses/components/CourseExamPanel.tsx#L37) và [hội thoại](../src/features/courses/components/CourseChatPanel.tsx#L33).

## 2. Những cải tiến dễ nhận thấy

| Vị trí | Quan sát | Thay đổi và cách kiểm tra |
| --- | --- | --- |
| [Điều hướng](../src/components/layout/TopNav.tsx#L44) | Trên khung 390 px, vùng nội dung đo được rộng 620 px. “Thẻ nhớ” và “Cài đặt” nằm ngoài khung ban đầu ở cả Thư viện và Thẻ nhớ. | Dùng thanh điều hướng gọn hoặc menu phụ. Các đích chính phải truy cập được mà không kéo ngang ở 360, 390 và 430 px, với cả tiếng Việt và Anh. |
| [Tìm tài liệu](../src/app/page.tsx#L155) | Tìm “cau truc du lieu” báo “Thư viện của bạn đang trống”. Gõ đủ dấu tìm được “Cấu trúc dữ liệu”. | Chuẩn hóa dấu, khoảng trắng và các chữ đ, Đ khi so khớp. Tách ba trạng thái thư viện trống, bộ lọc không khớp và tải thất bại. Có nút xóa bộ lọc hoặc thử lại đúng ngữ cảnh. |
| [Nhập nhiều tệp](../src/app/page.tsx#L57) | Đọc mã cho thấy một lỗi dừng vòng lặp, các tệp sau chưa được xử lý. Vùng chọn tệp dùng `div` có `onClick` và input bị ẩn. | Dùng nút có thể kích hoạt bằng bàn phím. Với ba tệp hợp lệ, lỗi, hợp lệ, hiển thị hai thành công và cho thử lại riêng tệp lỗi. |
| [Reader và Studio](../src/features/workspace/StudioPane.tsx#L91) | Ghi chú nhanh ở mục 2 mở đúng mục. Trên điện thoại, tab Coach nằm ngoài phần thấy ngay trong bảng “AI”. Ngay cả ở 1366 px, tên tab này bị cắt ở bố cục thử. | Giữ thao tác ghi chú một chạm. Đặt tên bảng là “Công cụ học”, làm rõ còn tab khác và tự cuộn đến tab được chọn. Đưa lối vào Coach lên Thư viện. |
| [Ghi chú](../src/features/notes/components/vault/VaultNotePane.tsx#L266) | Có tự lưu và lưu khi đổi tab. Khi rời trình soạn thảo, yêu cầu lưu nền có thể thất bại mà người dùng không biết. Đây là rủi ro từ mã, chưa xác nhận mất dữ liệu thực tế. | Giữ bản nháp cục bộ đến khi máy chủ xác nhận. Khi kết nối lại, cho khôi phục hoặc đối chiếu phiên bản. Thử mất mạng trong khoảng chờ tự lưu 800 ms. |
| [Tra cứu liên tài liệu](../src/features/courses/api.ts#L79) | Đã có API tìm khái niệm liên quan và số ghi chú, thẻ tại mỗi mục. Chưa thấy giao diện gọi hàm này trong `src`. | Thử nút “Đối chiếu tài liệu khác” khi chọn đoạn, hiện tối đa ba nguồn, mở đúng đoạn và quay lại được vị trí cũ. Cho phép giới hạn trong môn hiện tại. |

## 3. Đo đúng điều người học đã làm được

**Tách vị trí đọc, phạm vi đã học và khả năng nhớ.** Trong phép thử cập nhật vị trí, nhảy đến mục 4/4 rồi quay lại mục 1 làm tiến độ đổi từ 100% xuống 25%. [API tài liệu](../src/app/api/documents/%5Bid%5D/route.ts#L100) lấy vị trí hiện tại chia tổng số mục. [Bộ đếm thời gian](../src/features/workspace/workspace-store.tsx#L256) cộng 30 giây mỗi lần tab Reader đang hiển thị và gửi `unitsRead: 0`. Ôn thẻ ở trang riêng không đi qua bộ đếm đó.

- Hiển thị “Đang ở mục 1/4” tách khỏi “Đã đọc”. Cho phép đánh dấu đã hoàn thành từng mục. Nhảy theo trích dẫn không tự hoàn thành chương hay làm mất tiến độ.
- Tính thời gian cho phiên học đang hoạt động ở các trang ôn và thi. Lưu phần lẻ khi thoát, tránh đếm đôi nhiều tab, cho tạm dừng khi rời máy. Đọc lâu có thể không cần cuộn nên tránh tự coi mọi khoảng im lặng là bỏ học.
- [Coach](../src/lib/learning/mastery.ts#L249) tính “Tỷ lệ nhớ 7 ngày” bằng tỷ lệ lượt không bấm Quên trong 7 ngày gần đây. Với một lượt đầu bấm Tốt, có dùng gợi ý và điểm tự nhớ mẫu 0,4, kết quả vẫn là 100%. Đổi nhãn thành “Lượt tự đánh giá từ Khó trở lên trong 7 ngày qua” hoặc nêu rõ công thức. Đo khả năng nhớ sau 7 ngày riêng bằng lượt đầu không gợi ý sau khoảng thời gian đó, kèm số mẫu và trạng thái thiếu dữ liệu.
- [Điểm thành thạo](../src/lib/learning/mastery.ts#L390) hiện có thể cao nhưng vẫn gắn nhãn yếu nếu một thẻ vừa bị quên. Giao diện thử hiện “90% · Cần ôn gấp”. Nên ghi rõ “Vừa quên 1 thẻ về FIFO”, độ phủ và số lần tự nhớ độc lập. Chỉ nâng mức tin cậy sau khi kiểm tra lại ở buổi khác. Với môn học, kèm số tài liệu đã có điểm vì [điểm trung bình](../src/features/courses/service.ts#L166) đang bỏ qua tài liệu chưa kiểm tra.

### Bảo đảm nguồn của câu hỏi và lời giải

1. Khi mục đã chọn không có văn bản, [Chat](../src/features/chat/service.ts#L233), [Quiz](../src/features/quiz/service.ts#L467) và [thẻ AI](../src/features/flashcards/service.ts#L675) có đường tìm rộng ra tài liệu. Cần báo rõ phạm vi và cho chọn nhận dạng văn bản hoặc mở rộng tìm kiếm. Nêu nguyên nhân nếu không đủ dữ liệu.
2. Hàm [chuẩn hóa câu hỏi](../src/features/quiz/service.ts#L77) giữ nguyên mục 999 trong phép thử độc lập. [Đề thi tổng hợp](../src/features/courses/rag-service.ts#L299) có thể thay mã nguồn không hợp lệ bằng một tài liệu theo thứ tự. Kiểm tra cặp tài liệu và mục có thực sự nằm trong ngữ cảnh đã gửi. Nếu sai, thử tạo lại câu đó hoặc ghi “Chưa xác minh nguồn”, loại khỏi điểm theo mục.
3. [Chat](../src/features/chat/service.ts#L522) có thể lưu các đoạn tìm thấy khi câu trả lời không trích nguồn hợp lệ. Phân biệt “Đoạn AI đã dẫn” với “Đoạn liên quan”. Với tự luận, thay cách chỉ lấy [hai đoạn đầu của mục](../src/features/quiz/service.ts#L644) bằng đoạn phù hợp với câu hỏi, có thể mở lại từ phần giải thích.
4. [Bộ đo truy xuất](../tests/evals/rag-eval.ts#L73) hiện có thể tính đoạn trích hợp lệ dù sai mục. Trong ca đối chứng cố ý đặt mục kỳ vọng là 1 nhưng chỉ truy xuất mục 2, Recall@5 và MRR đều bằng 0, điểm đoạn trích vẫn bằng 1. Tách kiểm tra đoạn có tồn tại khỏi kiểm tra đúng nguồn, bổ sung ca không có đáp án, sai mục, từ đồng nghĩa, truy vấn Việt không dấu và tài liệu có OCR lỗi. Ba ca chuẩn hiện có chưa đủ để suy ra độ chính xác của AI trong thực tế.

## 4. Tính năng nên đầu tư sau khi sửa các điểm trên

**Một phiên “Học tiếp hôm nay” ngay tại Thư viện.** Tận dụng lịch FSRS, các lỗi Quiz, ghi chú Feynman, ngày thi và vị trí đọc hiện có. Người học chọn thời lượng, thấy lý do của bước đầu tiên và bắt đầu trong một lần bấm. Với tài liệu mới, đề nghị đọc một mục rồi thử giải thích bằng lời của mình. Khi chưa thiết lập AI, vẫn có thể tự kiểm tra với ghi chú hoặc thẻ có sẵn.

### Phiên 10 phút cho người hay nhầm ngăn xếp và hàng đợi

| Thời gian | Việc của người học | Phản hồi mong muốn |
| --- | --- | --- |
| 3 phút | Ôn các thẻ thực sự đến hạn, thử trả lời trước khi lật. | Ghi nhận có dùng gợi ý hay không. |
| 4 phút | Giải thích vì sao thao tác hoàn tác phù hợp với ngăn xếp. | Đối chiếu lời giải với đoạn gốc, chỉ rõ chỗ nhầm thứ tự. |
| 3 phút | Giải tình huống khác về thứ tự phục vụ trong hàng chờ. | Lưu kết quả theo khái niệm, hẹn kiểm tra lại ở buổi sau. |

Nên thử cách này vì nghiên cứu lớp học ghi nhận lợi ích của việc tự nhớ lại kiến thức và các nghiên cứu về ôn cách quãng cho thấy khoảng ôn phù hợp phụ thuộc vào thời gian cần ghi nhớ. Phân bổ 3–4–3 là ví dụ thiết kế cần thử nghiệm. Xem [tổng quan của Agarwal và cộng sự](https://eric.ed.gov/?id=EJ1319572) và [phân tích tổng hợp của Cepeda và cộng sự](https://pubmed.ncbi.nlm.nih.gov/16719566/).

## 5. Thứ tự triển khai và đo kết quả

| Đợt | Phạm vi | Tiêu chí ra quyết định |
| --- | --- | --- |
| 1 · Độ tin cậy | Trạng thái chấm, lịch và hạn mức thẻ, giới hạn phút, lưu nháp đề thi. Sửa song song thanh điều hướng và tìm không dấu nếu có nguồn lực. | Tất cả ca tái hiện ở trên trở thành kiểm thử hồi quy. Không mất đáp án, không lặp thẻ trước hẹn, không tính lỗi AI là sai kiến thức. |
| 2 · Chất lượng phản hồi | Kiểm tra nguồn, đưa đúng lỗi vào quiz, tách thời gian, độ phủ và tự nhớ. | Lấy mẫu câu có nguồn đúng, mở được đúng đoạn và giải thích được vì sao Coach đề nghị ôn. Đếm riêng câu không đủ dữ liệu. |
| 3 · Học tiếp | Thử luồng từ Thư viện đến một phiên ngắn, kết hợp tài liệu trong môn và bài tập tình huống. | So với luồng cũ, theo dõi thời gian đến lần tự trả lời đầu tiên, tỷ lệ hoàn thành trong thời lượng chọn và tỷ lệ tự trả lời đúng ở buổi sau. |

**Cách đo** lưu thống kê tối thiểu tại máy. Với khả năng ghi nhớ, tính mỗi khái niệm một lần ở lần thử đầu sau 6–8 ngày, ghi rõ số mẫu đủ điều kiện và số chưa quay lại. Với vận dụng, dùng câu mới cùng khái niệm. Theo dõi riêng lần có gợi ý, lần không gợi ý và câu chưa chấm. Chưa có số liệu người học thực tế để cam kết mức cải thiện.

**Chi phí kỹ thuật cần theo dõi.** Bản build báo JavaScript tải lần đầu 269 kB cho Thư viện, 877 kB cho ôn một tay và 906 kB cho Reader. Đo thời gian đến khi lật được thẻ đầu trên thiết bị tầm trung và phân tích gói trước khi tách tải trình soạn thảo hoặc bộ hiển thị nặng. Có 74 tệp TypeScript/TSX trong `src` vượt mốc hướng dẫn 350 dòng. Ưu tiên tách đúng phần sắp sửa và thêm kiểm thử giao diện cho [các luồng đang kiểm tra thủ công](phase4-ui-checklist.md). Giữ nguyên URL, khóa lưu trữ và hợp đồng API hiện có khi triển khai.

## 6. Kiểm tra lại đợt 1

Ngày 16/12/2026, `npm run check` đạt TypeScript, ESLint và 212/212 ca trong 39 tệp, gồm 15 ca mới. `npm run build` thành công trên bản sao cùng ổ đĩa. Trên trình duyệt, thẻ vẫn chờ ở giây 56 và đã trở lại hàng ôn ở giây 61. Kiểm thử đồng hồ giả xác nhận chính xác mốc 59 và 60 giây. Đã thử chuyển tab môn học, mở nguồn, quay lại, tải lại, tạo đề khi thiếu AI và xem lại bài sau khi nộp.

[Bộ kiểm thử hồi quy](../tests/phase1-study-flow.test.ts) dùng SQLite tạm và mô phỏng phản hồi AI. Các bước dưới đây giúp kiểm tra lại qua giao diện sau khi thay đổi mã.

| Luồng | Cách kiểm tra | Kết quả mong đợi |
| --- | --- | --- |
| Quiz | Dùng đề có một câu trắc nghiệm đúng, một câu tự luận đã điền và chưa cấu hình AI. Chọn Chấm lại AI. | Hiện “1/1 · 1 câu chờ chấm”, giữ đáp án và số lần làm. Không có nút lưu câu chờ chấm thành thẻ sai. Nếu cả bài chưa chấm được, hiện “Chưa có điểm”. |
| Coach | Bỏ trống câu tự luận trong lần đầu. Làm lại, điền câu trả lời và để AI chấm lỗi. | Vẫn thấy điểm yếu kèm thời điểm của kết quả hợp lệ. Một câu đúng đơn lẻ chưa đủ để xếp mục vào nhóm vững chắc. |
| Lịch ôn | Đặt hạn mức một thẻ mới, tạo bốn thẻ, chọn Quên 1 phút rồi đổi tab. | Thẻ đã học quay lại khi đến hẹn. Ba thẻ mới khác chờ hạn mức. Các nút học thêm thẻ mới và thẻ ôn hoạt động riêng. |
| Mục tiêu ngày | Học trên hai tài liệu với mục tiêu 5, 10, 30 hoặc 480 phút. | Thời lượng các bước chính nằm trong số phút nguyên còn lại của cả ngày. Việc dài hơn nằm ở phần tùy chọn. Khi chưa có AI, có thể đọc lại hoặc tự giải thích. |
| Đề thi môn | Điền hai loại câu, đổi tab, mở nguồn rồi quay lại, tải lại và thử tạo đề khi chưa có AI. Sau đó nộp bài. | Bản nháp giữ đáp án. Bài nộp xem lại được trong lịch sử. Chỉ trắc nghiệm có nguồn xác định đóng góp vào tiến độ tài liệu. Tự luận dùng để tự đối chiếu. |
| Thư viện | Tìm “cau truc du lieu”, thử từ không khớp và xóa bộ lọc. Đổi Việt/Anh ở 360, 390, 430 px. | Tìm thấy “Cấu trúc dữ liệu”. Bộ lọc không khớp có thông báo riêng. Truy cập được cả năm đích điều hướng mà không kéo ngang. |

**Dữ liệu và giới hạn.** [Migration 0010](../drizzle/0010_dark_boomerang.sql) thêm bảng phiên thi. Đề và bài đã nộp ở SQLite. Đáp án chưa nộp ở trình duyệt theo môn và phiên, nên xóa dữ liệu trang hoặc đổi thiết bị sẽ không khôi phục được các đáp án này. Đồng hồ học chỉ chạy ở cửa sổ có tiêu điểm, cho phép tối đa ba phút đọc giữa các tương tác. Thời lượng kế hoạch là ước tính, không tự dừng buổi học. Kiểm tra trình duyệt dùng dữ liệu mẫu, chưa đánh giá chất lượng lời giải từ nhà cung cấp AI thực.
