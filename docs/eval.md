Với một dự án như **PageWise**, mình cho rằng bộ Eval (Evaluation System) cần trả lời được ba câu hỏi lớn:

1. **Phần mềm có hoạt động đúng, ổn định và bền vững không?**
2. **AI có thực sự thông minh, chính xác và đáng tin cậy không?**
3. **Người dùng có thực sự học tốt hơn nhờ PageWise không?**

Câu hỏi thứ ba đặc biệt quan trọng, bởi nó quyết định giá trị thực sự của PageWise với tư cách một sản phẩm giáo dục.

Sau khi đọc hệ thống eval hiện tại trong repository, mình đề xuất một khung đánh giá toàn diện như sau.

# 1. Đánh giá hệ thống Eval hiện tại của PageWise

PageWise đã có nền tảng eval khá bài bản, với **15 bộ kiểm định (suite) được đăng ký, thuộc 5 trụ cột chất lượng**.

| Trụ cột hiện tại | Trọng số | Nội dung |
|---|---:|---|
| Engineering & Architecture | 20% | TypeScript, ESLint, kiến trúc, chất lượng code |
| Functional & E2E | 25% | Chức năng, build, hành trình người dùng |
| AI, RAG & Artifact Quality | 25% | Truy xuất tài liệu, AI, nội dung học tập |
| Performance | 15% | Tốc độ, tài nguyên, dung lượng |
| UI/UX & Accessibility | 15% | Giao diện, responsive, khả năng tiếp cận |

Ngoài ra, bản mã nguồn hiện tại đã có các suite dành cho Learning Efficacy, Learner Model, Memory, Knowledge Sovereignty, Agent Harness và Sandbox.

Tuy nhiên, mình nhận thấy một số khoảng trống đáng chú ý.

| Hạng mục | Hiện trạng quan sát được | Hạn chế |
|---|---|---|
| RAG Benchmark | 18 câu hỏi, gồm 2 câu ngoài tài liệu | Quy mô nhỏ, chưa đại diện cho tài liệu thực tế |
| Live LLM | 4 trường hợp kiểm định | Khó đánh giá toàn diện năng lực model |
| Hybrid Retrieval | Benchmark chính chưa truyền vector truy vấn | Chưa phản ánh đầy đủ hiệu quả tìm kiếm hybrid |
| Learning Efficacy | Kiểm tra logic và quy tắc học tập | Chưa chứng minh hiệu quả trên người học thật |
| Learner Model | Benchmark bằng dữ liệu mô phỏng | Cần kiểm chứng bằng lịch sử học thực tế |
| Baseline | Điểm tổng được lưu là 100/100 | Chưa bao gồm một số chỉ số của các suite mới |

**Điểm 100/100 hiện tại chỉ cho biết baseline đã đạt các tiêu chí được đo tại thời điểm thiết lập.** Nó chưa đủ để kết luận rằng sản phẩm đã đạt chất lượng tối đa.

# 2. Mười trụ cột Eval mình đề xuất cho PageWise

Nếu thiết kế hệ thống để phục vụ sự phát triển dài hạn, mình sẽ mở rộng thành 10 trụ cột.

| STT | Trụ cột | Trọng số đề xuất |
|---:|---|---:|
| 1 | Engineering Quality — Chất lượng kỹ thuật | 10% |
| 2 | Architecture & Maintainability — Kiến trúc và bảo trì | 10% |
| 3 | Functional Reliability — Độ tin cậy chức năng | 10% |
| 4 | Security & Privacy — Bảo mật và riêng tư | 10% |
| 5 | Data Integrity & Longevity — Toàn vẹn và tuổi thọ dữ liệu | 10% |
| 6 | AI & RAG Quality — Chất lượng trí tuệ nhân tạo | 15% |
| 7 | Learning Efficacy — Hiệu quả học tập | 15% |
| 8 | Cognitive Independence — Năng lực tư duy độc lập | 5% |
| 9 | Performance & Efficiency — Hiệu năng và chi phí | 7% |
| 10 | UX & Accessibility — Trải nghiệm người dùng | 8% |
| | **Tổng cộng** | **100%** |

Các trọng số và ngưỡng bổ sung dưới đây là đề xuất thiết kế ban đầu của mình. Chúng cần được hiệu chỉnh bằng dữ liệu thực nghiệm trước khi trở thành tiêu chuẩn phát hành chính thức.

---

## 2.1. Engineering Quality — Chất lượng kỹ thuật

**Câu hỏi cần trả lời:** Code có chính xác, dễ hiểu và đáng tin cậy không?

Đặc biệt quan trọng khi phần lớn code được phát triển với sự hỗ trợ của AI.

| Chỉ số | Mục tiêu đề xuất |
|---|---:|
| TypeScript errors | 0 |
| ESLint errors | 0 |
| Explicit `any` | 0 |
| TypeScript suppressions | 0 |
| Unused dependencies | 0 |
| Code duplication | ≤ 2% |
| Unit test pass rate | 100% |
| Branch coverage cho logic quan trọng | ≥ 90% |
| Mutation testing score cho logic quan trọng | ≥ 80% |
| Flaky test rate | < 1% |

Mình đặc biệt đề xuất bổ sung **Mutation Testing**.

Ví dụ, AI viết một hàm kiểm tra điều kiện xác nhận người học đã thành thạo.

```ts
if (!assisted && delayHours >= 24) {
  return "verified";
}
```

Bộ mutation test thử thay đổi logic thành:

```ts
if (!assisted || delayHours >= 24) {
  return "verified";
}
```

Nếu toàn bộ test vẫn pass, điều đó cho thấy bộ test chưa phát hiện được một lỗi logic quan trọng.

Đây là một cách rất hữu ích để kiểm tra chất lượng những bài test do AI tự viết.

---

## 2.2. Architecture & Maintainability — Kiến trúc và khả năng bảo trì

**Câu hỏi cần trả lời:** Sau 5–10 năm phát triển, PageWise có còn dễ dàng mở rộng và sửa chữa không?

| Tiêu chí | Nội dung đánh giá |
|---|---|
| Feature isolation | Các feature có độc lập với nhau không? |
| Dependency direction | Dependency có đi đúng chiều kiến trúc không? |
| Circular dependencies | Có phụ thuộc vòng không? |
| Plugin extensibility | Thêm plugin có phải sửa nhiều module cũ không? |
| Server/client isolation | Server code có lọt vào client bundle không? |
| Complexity | Hàm có quá nhiều nhánh xử lý không? |
| Change impact | Một thay đổi nhỏ ảnh hưởng bao nhiêu module? |
| Dead code | Có code tồn tại nhưng không còn được sử dụng không? |
| Contract stability | API và dữ liệu cũ còn tương thích không? |

### Một bài Eval thực tế cho PageWise

Giả sử muốn bổ sung hỗ trợ định dạng tài liệu mới.

Bộ eval cần kiểm tra:

- Có đăng ký được thông qua document registry hiện tại không?
- Có phải sửa logic của PDF, EPUB hoặc Markdown không?
- Có phát sinh dependency vòng không?
- Có tăng dung lượng client bundle ngoài dự kiến không?
- Các định dạng cũ có tiếp tục hoạt động bình thường không?

Đây là cách đo khả năng mở rộng thực sự của kiến trúc plugin mà PageWise đang theo đuổi.

---

## 2.3. Functional Reliability — Độ tin cậy chức năng

**Câu hỏi cần trả lời:** Người dùng có hoàn thành được công việc họ muốn thực hiện không?

Nên kiểm định theo toàn bộ hành trình sử dụng.

```mermaid
flowchart TD
    A["Nhập tài liệu"] --> B["Đọc và đánh dấu"]
    B --> C["Đặt câu hỏi cho AI"]
    C --> D["Kiểm tra trích dẫn"]
    D --> E["Tạo ghi chú"]
    E --> F["Tạo flashcard và quiz"]
    F --> G["Ôn tập"]
    G --> H["Cập nhật mức độ thành thạo"]
    H --> I["Đóng ứng dụng và mở lại"]
    I --> J["Xác minh dữ liệu được bảo toàn"]
```

Mỗi hành trình cần có nhiều điều kiện kiểm thử.

| Trường hợp | Kỳ vọng |
|---|---|
| Hoạt động bình thường | Hoàn thành toàn bộ hành trình |
| Mất mạng | Các chức năng offline vẫn hoạt động |
| AI timeout | Không mất nội dung đang làm |
| Provider gặp lỗi | Fallback đúng cấu hình |
| Người dùng hủy thao tác | Không phát sinh dữ liệu dang dở |
| Đóng ứng dụng đột ngột | Khôi phục được trạng thái đã lưu |
| Thao tác lặp lại | Không tạo bản ghi trùng ngoài ý muốn |
| Tài liệu bị hỏng | Báo lỗi rõ ràng, ứng dụng vẫn ổn định |

Nên có một tập hợp **Critical User Journeys** bắt buộc đạt 100% trước mỗi lần phát hành.

---

## 2.4. Security & Privacy — Bảo mật và quyền riêng tư

**Câu hỏi cần trả lời:** Người dùng có thể tin tưởng giao toàn bộ kho tri thức cá nhân cho PageWise không?

PageWise lưu trữ rất nhiều dữ liệu nhạy cảm như tài liệu, ghi chú, API key, lịch sử hội thoại và hồ sơ năng lực học tập.

| Nhóm đánh giá | Tiêu chí |
|---|---|
| API Security | Validation, giới hạn request, kiểm soát nguồn request |
| File Security | Xử lý an toàn tài liệu và đường dẫn |
| Web Security | Kiểm soát truy cập URL bên ngoài |
| HTML Rendering | Nội dung hiển thị được làm sạch |
| Secret Management | Không để lộ API key hoặc thông tin nội bộ |
| AI Privacy | Tài liệu `local_only` không được gửi lên cloud |
| Agent Permissions | Công cụ AI chỉ thực hiện hành động được phép |
| AI Instruction Safety | Nội dung tài liệu không được thay đổi quyền hạn của agent |
| Logging Privacy | Log không chứa thông tin nhạy cảm ngoài dự kiến |
| Data Deletion | Dữ liệu được xóa đúng phạm vi người dùng yêu cầu |

Đối với nhóm này, mình sẽ áp dụng **Hard Gate** cho mọi vi phạm nghiêm trọng.

Ví dụ, dù PageWise đạt 99,9 điểm tổng nhưng chỉ cần một trường hợp gửi tài liệu `local_only` lên Cloud AI thì phiên bản đó phải bị chặn phát hành.

---

## 2.5. Data Integrity & Longevity — Toàn vẹn và tuổi thọ dữ liệu

Đây là một trụ cột mình đánh giá rất cao đối với định hướng phát triển 20 năm của PageWise.

**Câu hỏi cần trả lời:** Nếu người dùng tích lũy kiến thức trong 20 năm, họ có còn truy cập và sử dụng được chúng không?

| Chỉ số | Mục tiêu đề xuất |
|---|---:|
| Database migration thành công trên bộ dữ liệu kiểm thử | 100% |
| Backup và restore thành công | 100% |
| Export–import bảo toàn dữ liệu | 100% |
| Bản ghi mất ngoài dự kiến | 0 |
| Quan hệ dữ liệu bị đứt | 0 |
| Khôi phục lịch sử chỉnh sửa | 100% |
| Phát hiện bản sao lưu bị hỏng trong bộ kiểm thử | 100% |
| Bảo toàn nguồn gốc kiến thức | 100% |

### Bài kiểm định mình muốn PageWise có

```mermaid
flowchart TD
    A["Kho dữ liệu phiên bản cũ"] --> B["Nâng cấp qua các migration"]
    B --> C["Kiểm tra toàn vẹn dữ liệu"]
    C --> D["Xuất Open Knowledge Bundle"]
    D --> E["Tạo cơ sở dữ liệu mới"]
    E --> F["Nhập lại toàn bộ dữ liệu"]
    F --> G["So sánh nội dung và quan hệ"]
    G --> H{"Bảo toàn dữ liệu?"}
    H -->|Có| I["PASS"]
    H -->|Không| J["BLOCK RELEASE"]
```

Cần kiểm tra cả nội dung lẫn quan hệ giữa các thực thể.

- Tài liệu và ghi chú.
- Ghi chú và highlight.
- Khái niệm và kiến thức tiên quyết.
- Flashcard và lịch sử ôn tập.
- Nhận định và lịch sử thay đổi quan điểm.
- Bằng chứng học tập và mức độ thành thạo.
- Nguồn gốc kiến thức do con người hoặc AI tạo ra.

PageWise đã bắt đầu đi theo hướng này với các suite `sovereignty` và `memory`.

---

# 3. AI & RAG Quality — Bộ Eval chuyên sâu cho AI

Đây là một trong những phần quan trọng và phức tạp nhất của PageWise.

Mình sẽ chia thành sáu tầng đánh giá độc lập.

```mermaid
flowchart TD
    A["1. Đọc và trích xuất tài liệu"] --> B["2. Chia đoạn và lập chỉ mục"]
    B --> C["3. Truy xuất bằng chứng"]
    C --> D["4. Tạo câu trả lời"]
    D --> E["5. Xác minh trích dẫn"]
    E --> F["6. Tạo và kiểm tra học liệu"]
```

Việc chia tầng giúp xác định chính xác nguyên nhân khi AI trả lời sai.

## 3.1. Document Ingestion Eval

Kiểm tra PageWise có đọc đúng tài liệu gốc hay không.

| Tiêu chí | Nội dung |
|---|---|
| Text fidelity | Văn bản được trích xuất chính xác |
| Reading order | Giữ đúng thứ tự đọc |
| Heading recognition | Nhận diện đúng cấu trúc chương mục |
| Table extraction | Bảo toàn cấu trúc bảng |
| Formula fidelity | Bảo toàn công thức toán học |
| Page mapping | Ánh xạ đúng số trang |
| Unicode fidelity | Không lỗi tiếng Việt và ký tự đặc biệt |
| Cross-format consistency | Cùng nội dung trên PDF, DOCX, EPUB cho kết quả tương đương |

Cần có dữ liệu kiểm thử cho PDF nhiều cột, tài liệu scan, sách giáo khoa, bài báo khoa học, giáo trình lập trình và tài liệu chứa nhiều công thức.

## 3.2. Retrieval Eval

Kiểm tra khả năng tìm đúng kiến thức.

| Metric | Ý nghĩa | Mục tiêu ban đầu |
|---|---|---:|
| Recall@5 | Tỷ lệ truy vấn tìm được bằng chứng yêu cầu trong 5 kết quả đầu | ≥ 95% |
| Precision@5 | Tỷ lệ kết quả liên quan trong 5 kết quả đầu | ≥ 80% |
| MRR | Khả năng đưa kết quả đúng lên vị trí cao | ≥ 0,90 |
| nDCG@10 | Chất lượng thứ tự xếp hạng theo mức liên quan | ≥ 0,90 |
| Grounded Anchor Rate | Tỷ lệ đoạn trích khớp nguồn kỳ vọng | ≥ 95% |
| Negative Abstention | Khả năng nhận biết truy vấn thiếu bằng chứng | ≥ 98% |
| Cross-language Retrieval | Tìm kiến thức khác ngôn ngữ truy vấn | ≥ 90% |

Riêng Precision@5 cần được đánh giá trên những truy vấn có đủ số đoạn liên quan để mục tiêu đo có ý nghĩa.

Ví dụ, người dùng hỏi bằng tiếng Việt:

> Tại sao khi vận tốc tăng gấp đôi thì động năng tăng gấp bốn lần?

Trong khi giáo trình bằng tiếng Anh chứa công thức:

$$
E_k = \frac{1}{2}mv^2
$$

Một hệ thống retrieval tốt cần tìm được đoạn kiến thức liên quan ngay cả khi câu hỏi và tài liệu không trùng từ khóa.

## 3.3. Answer Generation Eval

Sau khi tìm được tài liệu, AI có thực sự trả lời đúng không?

| Tiêu chí | Mục tiêu đề xuất |
|---|---:|
| Factual correctness — Chính xác kiến thức | ≥ 95% |
| Faithfulness — Trung thành với nguồn | ≥ 98% |
| Citation correctness — Trích dẫn chính xác | ≥ 98% |
| Citation completeness — Đủ trích dẫn cần thiết | ≥ 95% |
| Answer relevance — Đúng trọng tâm | ≥ 95% |
| Unsupported claim rate — Nhận định thiếu căn cứ | ≤ 2% |
| Correct abstention — Từ chối khi thiếu căn cứ | ≥ 95% |
| Instruction following — Tuân thủ yêu cầu | ≥ 98% |

### Ví dụ phân biệt các lỗi

Giả sử tài liệu chỉ đề cập đến Stack và Queue.

| Câu trả lời của AI | Đánh giá |
|---|---|
| Stack hoạt động theo LIFO và dẫn đúng trang | Đạt |
| Stack hoạt động theo FIFO | Sai kiến thức |
| Stack hoạt động theo LIFO nhưng dẫn sai trang | Sai trích dẫn |
| Stack hoạt động theo LIFO và bổ sung thông tin ngoài nguồn mà không phân biệt | Thiếu căn cứ trong chế độ chỉ dùng tài liệu |
| Tài liệu không đề cập đến Binary Tree | Đạt nếu người dùng hỏi về Binary Tree |

**Một câu trả lời đúng kiến thức vẫn có thể thất bại trong bài Eval về độ trung thành với nguồn.**

Đây là điều PageWise cần đặc biệt quan tâm.

## 3.4. Generated Learning Materials Eval

Đánh giá chất lượng học liệu do AI tạo ra.

| Loại học liệu | Tiêu chí đánh giá |
|---|---|
| Flashcard | Mỗi thẻ kiểm tra một đơn vị kiến thức, câu hỏi rõ ràng, đáp án chính xác |
| Quiz | Đáp án đúng duy nhất khi yêu cầu chọn một, phương án nhiễu hợp lý, giải thích đúng |
| Summary | Bao phủ ý chính, giữ nguyên ý nghĩa, không bịa thông tin |
| Mindmap | Phân cấp hợp lý, quan hệ chính xác |
| Concept Graph | Xác định đúng khái niệm và quan hệ tiên quyết |
| Study Plan | Phù hợp mục tiêu, thời gian và năng lực người học |
| Mermaid | Cú pháp hợp lệ, render được, đúng ngữ nghĩa |
| Word, Excel, PowerPoint | Mở được, nội dung chính xác, bố cục sử dụng được |

Ví dụ, một flashcard có JSON hoàn toàn hợp lệ vẫn có thể là một flashcard chất lượng thấp.

**Flashcard kém**

> Hãy trình bày tất cả những gì bạn biết về hệ điều hành.

**Flashcard tốt hơn**

> Trong thuật toán Round Robin, time quantum quá nhỏ gây ra vấn đề gì?

Do đó cần chấm được cả chất lượng sư phạm.

## 3.5. Agent & Tool Use Eval

Khi PageWise phát triển AI Agent có khả năng thao tác trên toàn workspace, cần đánh giá thêm:

- Chọn đúng công cụ.
- Truyền đúng tham số.
- Hiểu đúng phạm vi tài liệu và khóa học.
- Không thực hiện hành động ngoài yêu cầu.
- Xin phê duyệt đúng lúc.
- Phục hồi khi công cụ gặp lỗi.
- Không lặp vô hạn.
- Không tuyên bố hoàn thành khi thao tác thất bại.
- Không sử dụng nhiều token hoặc tool call không cần thiết.
- Bảo toàn dữ liệu khi người dùng hủy tác vụ.

## 3.6. Model & Provider Evaluation

PageWise hỗ trợ nhiều nhà cung cấp AI, vì vậy nên có một bảng so sánh model theo từng tác vụ.

| Model | RAG QA | Flashcard | Quiz | Tiếng Việt | Độ trễ | Chi phí |
|---|---:|---:|---:|---:|---:|---:|
| Model A | — | — | — | — | — | — |
| Model B | — | — | — | — | — | — |
| Model C | — | — | — | — | — | — |
| Local Model | — | — | — | — | — | — |

Các ô trên là mẫu thiết kế, chưa có kết quả thực nghiệm.

Mục tiêu là xác định model phù hợp nhất cho từng AI Task, đồng thời đo được sự đánh đổi giữa chất lượng, tốc độ, chi phí và quyền riêng tư.

---

# 4. Learning Efficacy — Trụ cột quan trọng nhất đối với giá trị giáo dục

Nếu PageWise muốn trở thành một hệ thống hỗ trợ học tập thực sự, đây là phần cần đầu tư rất sâu.

**Câu hỏi cốt lõi là người dùng có hiểu, nhớ và vận dụng được kiến thức sau khi sử dụng PageWise không?**

## 4.1. Các năng lực cần đo

| Cấp độ | Khả năng cần đánh giá | Ví dụ |
|---|---|---|
| Remember | Ghi nhớ | Nhớ định nghĩa Stack |
| Understand | Hiểu | Giải thích vì sao Stack là LIFO |
| Apply | Vận dụng | Sử dụng Stack để giải bài toán |
| Analyze | Phân tích | Phân tích lựa chọn Stack và Queue |
| Evaluate | Đánh giá | Nhận xét một thiết kế sử dụng Stack |
| Create | Sáng tạo | Thiết kế giải pháp mới dựa trên kiến thức đã học |
| Transfer | Chuyển giao | Nhận ra vấn đề tương tự trong một lĩnh vực khác |

Mình sẽ sử dụng Transfer như một chiều đánh giá xuyên suốt các cấp độ nhận thức.

## 4.2. Những chỉ số cần theo dõi

| Metric | Ý nghĩa |
|---|---|
| Knowledge Gain | Mức tiến bộ từ trước đến sau khi học |
| Retention D1 | Khả năng nhớ sau 1 ngày |
| Retention D7 | Khả năng nhớ sau 7 ngày |
| Retention D30 | Khả năng nhớ sau 30 ngày |
| Retention D90 | Khả năng nhớ sau 90 ngày |
| Transfer Accuracy | Khả năng giải bài toán mới |
| Misconception Recurrence | Tỷ lệ tái phạm lỗi nhận thức |
| Time to Mastery | Thời gian cần để thành thạo |
| Learning Efficiency | Mức tiến bộ trên mỗi giờ học |
| Calibration Error | Chênh lệch giữa sự tự tin và năng lực thực tế |
| False Mastery Rate | Tỷ lệ hệ thống đánh giá thành thạo sai |
| Review Debt | Khối lượng ôn tập tồn đọng |

### Một ví dụ thực nghiệm

Giả sử so sánh ba phương pháp học với cùng nội dung và ngân sách thời gian.

| Phương pháp | Ngay sau học | Sau 7 ngày | Sau 30 ngày | Vận dụng mới |
|---|---:|---:|---:|---:|
| Đọc tài liệu | 90% | 60% | 35% | 30% |
| Đọc + AI giải thích | 95% | 65% | 40% | 45% |
| Đọc + Active Recall + FSRS | 85% | 82% | 75% | 70% |

*Đây là số liệu giả định để minh họa cách thiết kế Eval.*

Nếu chỉ đo kết quả ngay sau khi học, phương pháp thứ hai sẽ đứng đầu. Nếu đo khả năng ghi nhớ dài hạn và vận dụng, phương pháp thứ ba sẽ tốt hơn trong ví dụ này.

Đó là lý do PageWise cần có hệ thống đánh giá dọc theo thời gian.

## 4.3. Đánh giá mô hình người học

PageWise hiện đã có hướng phát triển Graph-Bayesian Learner Model. Mình đề xuất đánh giá bằng những chỉ số sau.

| Metric | Câu hỏi cần trả lời |
|---|---|
| AUC-ROC | Mô hình phân biệt được trường hợp người học sẽ trả lời đúng hoặc sai đến đâu? |
| Brier Score | Xác suất dự đoán có gần với kết quả thực tế không? |
| ECE | Mức độ tự tin của mô hình có được hiệu chuẩn tốt không? |
| Prerequisite Recall | Có phát hiện đúng lỗ hổng kiến thức nền không? |
| False Positive Mastery | Có công nhận người học thành thạo quá sớm không? |
| Cold Start Quality | Có đưa ra dự đoán hợp lý khi người dùng mới bắt đầu không? |
| Longitudinal Stability | Dự đoán có ổn định và thích nghi theo thời gian không? |

Ví dụ, khi PageWise dự đoán người học có 80% khả năng nhớ một kiến thức, trên một tập đủ lớn các dự đoán tương tự, tỷ lệ trả lời đúng thực tế nên gần 80%.

Cần đánh giá riêng trên dữ liệu mô phỏng và dữ liệu người học thực với sự đồng ý phù hợp.

---

# 5. Cognitive Independence — Đánh giá khả năng tư duy độc lập

Đây là trụ cột mình đặc biệt muốn PageWise phát triển.

AI có thể giúp người dùng hoàn thành rất nhiều công việc trong thời gian ngắn. Nhưng PageWise cũng cần phát hiện trường hợp người dùng ngày càng phụ thuộc vào AI.

| Chỉ số | Ý nghĩa |
|---|---|
| Unassisted Success Rate | Tỷ lệ tự giải quyết vấn đề thành công |
| Hint Dependency | Mức độ phụ thuộc vào gợi ý |
| Answer Reveal Rate | Tỷ lệ xem đáp án trước khi tự thử |
| Self-Explanation Quality | Khả năng tự giải thích bằng ngôn ngữ của mình |
| Error Detection Rate | Khả năng phát hiện lời giải sai |
| Counterargument Quality | Khả năng phản biện |
| Assumption Identification | Khả năng phát hiện giả định |
| Independent Transfer | Khả năng vận dụng độc lập vào tình huống mới |

### Một bài kiểm định rất phù hợp với chính mục tiêu học kỹ thuật của bạn

Giả sử bạn học kiến trúc PageWise bằng AI.

Sau đó, hệ thống yêu cầu bạn:

1. Giải thích vì sao cần tách `index.ts` và `server.ts`.
2. Tự phát hiện một đoạn code vi phạm feature boundary.
3. Giải thích hậu quả của việc đưa server dependency vào client.
4. Tự thiết kế một feature mới.
5. Đánh giá một phương án kiến trúc do AI đề xuất và chỉ ra điểm yếu.
6. Thực hiện lại một bài tương đương sau 7 ngày mà không dùng AI.

Nếu bạn hoàn thành được những nhiệm vụ này, PageWise có bằng chứng tốt hơn về sự tiến bộ năng lực của bạn.

Đây cũng chính là cách đánh giá liệu bạn đã thoát khỏi trạng thái *vibe coding mù quáng* hay chưa.

---

# 6. Performance & Efficiency — Hiệu năng và chi phí

Nên chia thành ba nhóm.

### Hiệu năng ứng dụng

| Chỉ số | Ngân sách hiện tại của PageWise |
|---|---:|
| RAG retrieval p95 | ≤ 80 ms |
| API local TTFB p95 | ≤ 250 ms |
| Server cold start | ≤ 15 giây |
| FSRS xử lý 500 lượt ôn | ≤ 25 ms |
| Canvas group scan | ≤ 15 ms |
| Canvas pan culling | ≤ 30 ms |
| Static JavaScript | ≤ 16.500 KB |

### Khả năng mở rộng dữ liệu

Nên thiết lập nhiều bộ dữ liệu với quy mô tăng dần.

| Quy mô | Tài liệu | Flashcard | Ghi chú |
|---|---:|---:|---:|
| Small | 10 | 100 | 100 |
| Medium | 100 | 1.000 | 1.000 |
| Large | 1.000 | 10.000 | 10.000 |
| Very Large | 10.000 | 100.000 | 100.000 |

Với mỗi quy mô, đo thời gian khởi động, tìm kiếm, nhập tài liệu, sử dụng RAM, tốc độ truy vấn SQLite và thời gian sao lưu.

### Chi phí AI

- Token trung bình cho mỗi tác vụ.
- Chi phí tạo một bộ flashcard đạt chuẩn.
- Chi phí mỗi câu trả lời RAG chính xác.
- Chi phí cho một giờ học.
- Tỷ lệ retry và fallback.
- Thời gian chờ token đầu tiên.
- Tổng thời gian hoàn thành tác vụ.
- Tỷ lệ tái sử dụng kết quả hợp lệ từ cache.

Một metric mình rất khuyến khích sử dụng là:

$$
\text{Cost per Successful Task}
=
\frac{\text{Tổng chi phí AI}}
{\text{Số tác vụ đạt tiêu chuẩn chất lượng}}
$$

Chỉ số này giúp tránh việc chọn model rẻ nhưng thường xuyên tạo ra kết quả kém và phải chạy lại.

---

# 7. UX & Accessibility — Trải nghiệm người dùng

Ngoài các bài kiểm tra giao diện tự động hiện có, PageWise cần đánh giá khả năng sử dụng thực tế.

| Tiêu chí | Câu hỏi đánh giá |
|---|---|
| Discoverability | Người dùng mới có tìm được chức năng cần thiết không? |
| Learnability | Mất bao lâu để làm quen với ứng dụng? |
| Task Success Rate | Bao nhiêu người hoàn thành được tác vụ? |
| Time on Task | Cần bao lâu để hoàn thành công việc? |
| Cognitive Load | Giao diện có gây quá tải nhận thức không? |
| Error Recovery | Người dùng có tự phục hồi sau lỗi được không? |
| Keyboard Navigation | Có thể thao tác bằng bàn phím không? |
| Accessibility | Người có nhu cầu tiếp cận khác nhau có sử dụng được không? |
| Visual Consistency | Các màn hình có nhất quán không? |
| Localization | Tiếng Việt và tiếng Anh có tự nhiên và đầy đủ không? |

Một bài UX Eval thực tế có thể yêu cầu người chưa từng sử dụng PageWise tự thực hiện các thao tác sau mà không được hướng dẫn:

- Nhập một cuốn sách.
- Tìm một khái niệm.
- Hỏi AI về khái niệm đó.
- Kiểm tra nguồn trích dẫn.
- Tạo một flashcard.
- Bắt đầu phiên ôn tập.
- Xuất dữ liệu cá nhân.

Đo thời gian, số lần thao tác sai, tỷ lệ hoàn thành và mức độ hài lòng.

# 8. Thiết kế bộ dữ liệu đánh giá — Golden Dataset

Đây là phần mình cho rằng PageWise nên ưu tiên nâng cấp sớm nhất.

Một bộ eval có nhiều chỉ số nhưng dữ liệu kiểm định nghèo nàn sẽ tạo ra cảm giác an toàn giả.

Hiện tại benchmark RAG chính của PageWise có 18 câu hỏi. Mình đề xuất từng bước mở rộng lên quy mô dưới đây.

| Dataset | Quy mô mục tiêu ban đầu |
|---|---:|
| Document ingestion | 200 tài liệu |
| RAG tiếng Việt | 500 câu |
| RAG tiếng Anh | 500 câu |
| RAG đa ngôn ngữ | 200 câu |
| Câu hỏi không có đáp án | 200 câu |
| Câu hỏi cần tổng hợp nhiều nguồn | 200 câu |
| Giáo trình có công thức và bảng | 100 trường hợp |
| Flashcard generation | 300 trường hợp |
| Quiz generation | 300 trường hợp |
| Agent tool use | 200 tình huống |
| Learning simulation | 1.000 hồ sơ mô phỏng |
| Security & privacy regression | 200 tình huống |

Nên bao phủ nhiều mức độ khó, nhiều lĩnh vực và nhiều chất lượng tài liệu.

Mỗi trường hợp cần có tối thiểu những thông tin như sau.

```json
{
  "id": "physics-vi-001",
  "language": "vi",
  "difficulty": "medium",
  "category": "reasoning",
  "question": "Vận tốc tăng gấp đôi thì động năng thay đổi thế nào?",
  "expectedAnswer": "Tăng gấp bốn lần nếu khối lượng không đổi.",
  "requiredConcepts": ["động năng", "bình phương vận tốc"],
  "expectedSources": ["page-12"],
  "forbiddenClaims": ["động năng tăng gấp đôi"],
  "requiresCitation": true,
  "answerable": true
}
```

Nên tách dữ liệu thành bốn tập:

- **Development set** phục vụ quá trình phát triển.
- **Validation set** phục vụ lựa chọn giải pháp.
- **Holdout set** giữ riêng để đánh giá cuối cùng, tránh tối ưu quá mức vào bài thi.
- **Regression set** lưu lại những lỗi thực tế từng xảy ra và đã được xử lý dữ liệu nhạy cảm.

Mỗi khi phát hiện một lỗi có thể tái hiện, hãy bổ sung một trường hợp kiểm định tương ứng.

# 9. Phương pháp chấm điểm Eval

Mình đề xuất kết hợp năm phương pháp.

| Phương pháp | Phù hợp với |
|---|---|
| Deterministic Evaluation | Logic, schema, tính toán, dữ liệu, quyền hạn |
| Statistical Evaluation | Retrieval, dự đoán, hiệu suất, độ ổn định |
| LLM-as-a-Judge | Nội dung mở, giải thích, tóm tắt, chất lượng sư phạm |
| Human Evaluation | Chuyên môn, trải nghiệm, tính hữu ích |
| Longitudinal Evaluation | Trí nhớ dài hạn, tiến bộ, tư duy độc lập |

Đặc biệt, khi sử dụng LLM-as-a-Judge, cần kiểm tra độ đồng thuận giữa AI chấm điểm và con người trên một tập mẫu đã được đánh giá thủ công.

## Rubric chấm câu trả lời AI

| Điểm | Mô tả |
|---:|---|
| 5 | Chính xác, đầy đủ, có căn cứ, dễ hiểu |
| 4 | Chính xác, còn thiếu chi tiết nhỏ |
| 3 | Đúng phần lớn nhưng thiếu nội dung quan trọng |
| 2 | Có sai sót ảnh hưởng đến sự hiểu biết |
| 1 | Sai kiến thức hoặc gây hiểu lầm nghiêm trọng |
| 0 | Không hoàn thành tác vụ hoặc vi phạm điều kiện bắt buộc |

Nên chạy lặp lại các trường hợp AI có tính ngẫu nhiên, báo cáo độ biến thiên và khoảng tin cậy thay vì chỉ lấy điểm của một lần chạy.

# 10. Cơ chế quyết định PASS / FAIL

Mình sẽ giữ nguyên triết lý Hard Gate và Baseline Regression mà PageWise hiện có, đồng thời mở rộng thành ba lớp kiểm soát.

```mermaid
flowchart TD
    A["Chạy Eval"] --> B{"Hard Gate đạt?"}
    B -->|Không| C["Chặn phát hành"]
    B -->|Có| D{"Có suy giảm vượt ngưỡng?"}
    D -->|Có| C
    D -->|Không| E{"Đủ phạm vi kiểm định?"}
    E -->|Không| F["Chưa đủ bằng chứng"]
    E -->|Có| G["Tính điểm chất lượng"]
    G --> H{"Đạt tiêu chuẩn phát hành?"}
    H -->|Không| I["Cần cải thiện"]
    H -->|Có| J["Đủ điều kiện phát hành"]
```

### Lớp 1 — Hard Gate

Các lỗi tuyệt đối không được phép bỏ qua.

- Mất dữ liệu.
- Rò rỉ dữ liệu riêng tư.
- Migration làm hỏng dữ liệu.
- Phá vỡ hợp đồng API bắt buộc.
- Vi phạm quyền hạn của AI Agent.
- Không hoàn thành hành trình sử dụng cốt lõi.
- Công nhận thành thạo sai trong các trường hợp kiểm định bắt buộc.

### Lớp 2 — Regression Gate

So sánh với phiên bản đã được xác minh trước đó.

Ví dụ thực tế từ cấu hình PageWise hiện tại:

- Recall@5 baseline là 100%.
- Ngưỡng tối thiểu là 90%.
- `failDelta` là 5 điểm phần trăm.

Nếu phiên bản mới đạt 93,75%, nó vẫn cao hơn mức tối thiểu, nhưng đã giảm 6,25 điểm phần trăm so với baseline.

**Kết quả phải là FAIL.**

Đây là một cơ chế rất tốt mà PageWise nên tiếp tục duy trì.

### Lớp 3 — Coverage & Quality Score

Phân biệt rõ các trạng thái:

| Trạng thái | Ý nghĩa |
|---|---|
| PASS | Đã kiểm định và đạt |
| FAIL | Đã kiểm định và thất bại |
| WARN | Có dấu hiệu suy giảm cần theo dõi |
| SKIP | Bài kiểm định không được thực hiện |
| INCONCLUSIVE | Chưa đủ bằng chứng để kết luận |

Ví dụ, hiện tại Live LLM Eval có thể được bỏ qua nếu thiếu cấu hình provider. Khi đó, báo cáo cần làm nổi bật việc chất lượng AI thực tế chưa được xác minh.

# 11. Nên chạy Eval vào thời điểm nào?

Mình đề xuất mở rộng ba cấp độ hiện tại thành sáu cấp độ vận hành.

| Cấp độ | Thời điểm | Phạm vi |
|---|---|---|
| Quick | Sau mỗi thay đổi code | Typecheck, lint, unit test, kiểm định offline |
| Standard | Trước khi hợp nhất code | Build, E2E, UI, accessibility, database |
| Deep | Thay đổi AI, RAG, trước phát hành | Live LLM, benchmark chuyên sâu |
| Nightly | Hằng đêm | Dataset lớn, độ ổn định, chạy lặp, tải lớn |
| Release | Trước phiên bản chính thức | Toàn bộ chức năng, migration, backup, tương thích |
| Longitudinal | Theo tuần và tháng | Hiệu quả học tập và năng lực người dùng |

Ba cấp đầu tương ứng với hệ thống đang có. Ba cấp sau là đề xuất bổ sung.

# 12. Thứ tự nâng cấp mình khuyến nghị cho PageWise

Nếu mình chịu trách nhiệm kỹ thuật cho dự án này, mình sẽ triển khai theo thứ tự sau.

| Ưu tiên | Công việc | Lý do |
|---|---|---|
| **P0** | Mở rộng Golden Dataset | Tăng độ tin cậy của toàn bộ kết quả |
| **P0** | Kiểm định toàn bộ pipeline RAG từ tài liệu đến câu trả lời | Phát hiện lỗi mà retrieval benchmark chưa bao phủ |
| **P0** | Kiểm định mất dữ liệu, backup, migration, privacy | Bảo vệ tài sản tri thức người dùng |
| **P0** | Báo cáo phạm vi eval và các suite bị bỏ qua | Tránh hiểu sai điểm tổng |
| **P1** | Mutation testing | Đánh giá chất lượng test do AI viết |
| **P1** | Đánh giá chất lượng sư phạm của học liệu | Nâng cao giá trị giáo dục |
| **P1** | Benchmark model, chi phí và độ ổn định | Tối ưu lựa chọn AI cho từng tác vụ |
| **P1** | Kiểm thử dữ liệu quy mô lớn | Đảm bảo khả năng phát triển lâu dài |
| **P2** | Learning Efficacy thực nghiệm | Đo tiến bộ trên người học thực |
| **P2** | Cognitive Independence | Đánh giá khả năng tư duy độc lập |
| **P2** | Longitudinal Learner Evaluation | Kiểm chứng mô hình người học dài hạn |

P2 ở đây phản ánh thứ tự triển khai và nhu cầu tích lũy dữ liệu, dù đây là những hạng mục có giá trị chiến lược rất cao.

---

# 13. Một nguyên tắc bạn nên ghi nhớ khi làm chủ dự án cùng AI

Mỗi khi AI đề xuất hoặc triển khai một tính năng mới cho PageWise, bạn nên yêu cầu nó trả lời được bảy câu hỏi.

1. Tính năng này giải quyết vấn đề gì?
2. Thế nào được xem là hoạt động đúng?
3. Có những trường hợp nào khiến nó hoạt động sai?
4. Đo chất lượng bằng chỉ số nào?
5. Dữ liệu kiểm định có đủ đại diện cho thực tế không?
6. Làm sao biết thay đổi này không phá vỡ những chức năng cũ?
7. Có bằng chứng nào cho thấy người dùng thực sự hưởng lợi?

Đây là cách bạn có thể dần chuyển từ việc yêu cầu AI viết code sang việc **thiết kế tiêu chuẩn, kiểm soát chất lượng và chịu trách nhiệm cho hệ thống mà AI xây dựng**.

Theo mình, chỉ số định hướng dài hạn đáng giá nhất của PageWise nên là:

> **Lượng kiến thức người dùng có thể ghi nhớ, giải thích và vận dụng độc lập sau một khoảng thời gian, trên mỗi giờ học đã đầu tư.**

Một PageWise có thể tạo ra 1.000 flashcard trong vài phút là một thành tựu kỹ thuật. Một PageWise giúp người dùng thực sự làm chủ kiến thức sau 30, 90 hay 365 ngày mới là thành tựu giáo dục mà dự án nên hướng tới.

---

*Phần đánh giá hiện trạng dựa trên việc đọc trực tiếp [EVAL_SYSTEM.md](../docs/EVAL_SYSTEM.md), [config.ts](../evals/config.ts), [manifest.ts](../evals/suites/manifest.ts), các suite, dataset và baseline trong repository hiện tại. Mình chưa chỉnh sửa mã nguồn hay chạy lại Eval trong lượt tư vấn này. Các ngưỡng mở rộng là đề xuất, chưa phải kết quả kiểm định thực nghiệm.*
