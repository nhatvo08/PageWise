# PageWise Unified Evaluation System

Đề xuất gốc ở [eval.md](eval.md). Các trọng số tại [config.ts](../evals/config.ts), danh mục suite tại [manifest.ts](../evals/suites/manifest.ts) và quy tắc quyết định tại [scoring.ts](../evals/core/scoring.ts) là cấu hình thực thi. Dùng Node 24 trở lên ở thư mục gốc. Cài dependency bằng `npm ci` và trình duyệt bằng `npm run browser:install`. Trên Windows các smoke mặc định dùng Edge. Trên Linux đặt `PW_BROWSER` trỏ đến file thực thi Chromium cho Office.

## Chọn phạm vi

| Lệnh | Thời điểm và bằng chứng |
|---|---|
| `npm run eval:quick` | Mỗi thay đổi. TypeScript, ESLint, Vitest, kiến trúc, mutation, quyền, hành trình offline, RAG, học liệu, mô phỏng và microbenchmarks |
| `npm run eval:standard` | Trước khi merge. Thêm build, smoke cục bộ, E2E, migration, restore, runtime, giao diện và axe |
| `npm run eval:deep` | Khi đổi AI hoặc retrieval. Thêm validation, Live LLM, Office, theme sepia và tablet |
| `npm run eval:nightly` | Thêm ba lượt Vitest chọn lọc, bốn mức tải và 167 cohort mô phỏng |
| `npm run eval:release` | Thêm holdout, yêu cầu baseline, đủ bằng chứng cả 10 trụ cột, judge có đối chiếu thủ công và điểm tối thiểu 90 |
| `npm run eval:longitudinal` | Theo tuần hoặc tháng. Chỉ đọc các tệp nghiên cứu được cấp riêng. Thiếu quan sát sẽ trả INCONCLUSIVE |

`release` bao hàm `nightly`, `deep`, `standard`, `quick`. Nghiên cứu người học chạy riêng để CI không cần truy cập dữ liệu cá nhân. Lịch GitHub Actions trong [eval.yml](../.github/workflows/eval.yml) chạy Nightly lúc 18 giờ 15 UTC, cho phép chạy thủ công Deep, Nightly hoặc Release. Các lần chạy có provider có thể phát sinh chi phí. CI hiện có vẫn chạy Standard trên PR.

```powershell
npm run eval -- list
npm run eval:codebase
npm run eval:quick -- --pillar=security,integrity
npm run eval:standard -- --suite=durability --verbose
npm run eval:deep -- --suite=rag-pipeline,document-ingestion,learning-materials
npm run --silent eval -- --tier=quick --json
npm run eval:compare -- --tier=standard
npm run eval:models
```

Bộ lọc chạy phần giao của tier, pillar và suite. Lượt lọc chỉ in kết quả, không thay bản báo cáo đầy đủ. Nếu chỉ chọn suite cần build, hãy chuẩn bị bản build trước. Dùng `EVAL_SERIAL=1` khi thiếu RAM. Bộ kiểm tra kỹ thuật tự tuần tự hóa khi RAM trống dưới 6 GiB.

## Đọc báo cáo

Mở `.eval-results/latest-<tier>.md` để xem nhóm lỗi, từng gate, điểm và delta. File JSON cùng tên chứa dữ liệu máy đọc được, bao gồm danh sách metric chưa có baseline và chi tiết từng suite. Các bản cũ nằm ở `.eval-results/runs/<runId>-<tier>.json`. Báo cáo AST riêng nằm ở `.eval-results/codebase-audit.md`.

1. Đọc `status`, `hardGateFailures`, `regressionFailures`. Một hard gate hỏng, suite lỗi hoặc suy giảm vượt `failDelta` khiến cả lượt FAIL, mã thoát 1.
2. Đọc `coverage.completed / planned`. Suite ngoài tier nằm ở `outOfTier`. Suite thiếu cấu hình hoặc chưa đủ bằng chứng nằm ở `missing`. Các gate bị bỏ qua nằm ở `skippedGates`. `partial` cho biết đang lọc. `scoredWeight` là tổng trọng số có điểm. `unbaselined` liệt kê chỉ số chưa thể so sánh. Một chỉ số mới vẫn được kiểm tra bằng gate nếu có.
3. Khi thiếu bằng chứng, trạng thái là INCONCLUSIVE. Mã thoát 2 ở Release, Longitudinal, khi không có suite hoàn tất hoặc dùng `--strict`. Deep và Nightly cho phép CI chạy offline khi thiếu Live LLM. Thiếu provider không tạo điểm model.
4. WARN cho biết soft gate hoặc `warnDelta` vượt ngưỡng. Mặc định WARN trả 0, `--strict` trả 1. PASS trả 0. SKIP ở từng suite cho biết bài không chạy. Lượt Release đã lọc hoặc dùng `--no-baseline` không thể xác nhận phát hành.
5. Điểm trụ cột là trung bình các suite có điểm và đủ bằng chứng. Điểm tổng là tổng điểm trụ cột nhân trọng số chia cho tổng trọng số có điểm. Các suite đo quan sát thực không tự quy đổi sang 100. Điểm vẫn có thể hiển thị để chẩn đoán khi lượt chạy thất bại hoặc thiếu bằng chứng. Ngưỡng Release 90 là lựa chọn ban đầu, cần hiệu chỉnh thực nghiệm.

| ID | Trọng số | Cách đọc |
|---|---:|---|
| engineering | 10% | TSC, ESLint và thiếu khóa i18n bằng 0. Vitest cần đạt 100% số test đã thực thi. Theo dõi test skip trong gate. Branch ≥90%, mutation ≥80%, flaky <1% |
| architecture | 10% | Không thêm any, suppression, dependency thừa hoặc lỗi boundary. Duplication ≤2%. Đọc runtime cycles, độ phức tạp và số file phụ thuộc bắc cầu vào thay đổi tracked so với HEAD |
| functional | 10% | 100% hành trình bắt buộc. Bao gồm nguồn, fallback giả lập, hủy, timeout, quiz, ôn thẻ, khởi tạo lại kết nối và mở lại trạng thái |
| security | 10% | 100% trường hợp. Quyền, tham số theo phạm vi, sandbox, đường dẫn, HTML, request, local-only, fallback và repair |
| integrity | 10% | Migration đầu tiên lên hiện tại, ZIP, pwkb, lịch sử, nguồn gốc, phát hiện hỏng. Số bảng thay đổi ngoài dự kiến bằng 0 |
| ai_quality | 15% | Tách kiểm tra adapter, truy xuất, đáp án, trích dẫn, học liệu, JSON, Mermaid, Office và model thật |
| learning | 15% | Giữ các gate chống công nhận thành thạo sớm. Tách kết quả mô phỏng khỏi quan sát thật |
| independence | 5% | Kiểm tra logic phản biện, hiệu suất không trợ giúp, giải thích, phát hiện lỗi và chuyển giao |
| performance | 7% | Canvas scan ≤15 ms, pan ≤30 ms, FSRS 500 lượt ≤25 ms, RAG p95 ≤80 ms, TTFB p95 ≤250 ms, cold start ≤15 s, JS ≤16.500 KB |
| ux_a11y | 8% | Không lỗi trang, console, tràn ngang hoặc vi phạm axe critical/serious. Đo khả năng nhận focus bằng Tab và tách đánh giá người dùng |

### Baseline

Các delta có hướng `higher`, `lower` hoặc `neutral`. Đọc `deltaMode` trong JSON. Với ratio tuyệt đối, từ 1 xuống 0,9375 là giảm 0,0625 tức 6,25 điểm phần trăm, vượt failDelta 0,05. Với percent, từ 10 ms lên 12 ms là +20%. Mức thay đổi nhỏ hơn `minAbsDelta` bỏ qua nhiễu cho chế độ percent. So sánh dùng dấu lớn hơn nghiêm ngặt. Không suy luận xu hướng từ một lần đo.

Chỉ sau khi xác minh một lượt đầy đủ PASS mới chủ động chạy `npm run eval:baseline:update -- --tier=standard`. Thêm `--run` để chạy lại. Lượt đã vô hiệu hóa baseline không được dùng để nâng mốc, kể cả khi nạp lại từ ổ đĩa. Hệ thống so sánh lại với mốc hiện hành trước khi ghi. Kiểm tra diff của `evals/baseline.json` và `evals/history.jsonl` trước khi commit. Không so trực tiếp tổng điểm cũ năm trụ cột với tổng điểm mới. Metric ID cũ vẫn dùng được khi đổi trụ cột.

## Phép đo kỹ thuật và dữ liệu

- `critical-mutation` phân tích AST của `computeDelayedRetention`, `computeNextConceptState` và `resolveMasteryTier`, đo hai kết quả cho mỗi if và toán tử điều kiện, thay phép so sánh, số học hoặc break rồi chạy lại các ca biên trong bộ nhớ. Mutation score bằng số mutant bị phát hiện chia tổng số mutant. `details.retention.survivors` và `details.mastery.survivors` cho biết vị trí còn sống. Kết quả giới hạn ở ba hàm trên.
- `repeated-tests` so trạng thái từng test trong ba lượt của các tệp eval-system, learner-model, sovereignty, settings-backup. Một lượt lỗi cũng chặn. Tỷ lệ flaky bằng số test đổi trạng thái chia tổng số định danh test.
- `durability` so snapshot 11 bảng theo khóa, kiểm tra file gốc, integrity_check, foreign_key_check, nhập thử, nhập lặp và phục hồi phiên bản ghi chú. Chi tiết chỉ số bảng theo thứ tự documents, notes, highlights, noteRevisions, concepts, conceptEdges, learningEvidenceEvents, flashcards, flashcardReviews, knowledgeClaims, claimRevisions.
- `scale.N` dùng dữ liệu tổng hợp gồm N tài liệu, 10N thẻ và 10N ghi chú. Đọc open, ingest, search, query và backup theo ms. Open là thời gian mở lại SQLite. RSS là bộ nhớ toàn tiến trình tại thời điểm lấy mẫu, đơn vị MiB. So sánh cùng máy và cùng điều kiện tải.

## Dữ liệu vàng và AI

Xem [benchmark.ts](../evals/datasets/benchmark.ts), [documents.ts](../evals/datasets/documents.ts) và [pipeline.ts](../evals/suites/pipeline.ts). Dữ liệu tổng hợp có thể tái tạo từ mã. Development dùng 20% nhóm, Deep và Nightly thêm 60% validation, Release thêm 20% holdout. Cùng một thí nghiệm luôn thuộc cùng tập. Holdout được giữ ngoài quá trình chạy hàng ngày nhưng mã sinh được công khai. Regression gồm bộ handbook song ngữ 18 câu và các ca lỗi trong test, chạy thường xuyên. Bổ sung ca tái hiện đã ẩn danh khi sửa lỗi.

Toàn bộ gồm 250 file của năm định dạng, trong đó 100 ca HTML/EPUB có bảng và công thức. PDF dùng hai cột và trang không có lớp chữ để kiểm tra phát hiện yêu cầu OCR. 1.600 câu được sinh từ 100 thí nghiệm với năm nguồn cho mỗi thí nghiệm. Có 500 câu VI, 500 EN, 200 đa ngôn ngữ, 200 thiếu thông tin, 200 tổng hợp. Các nhóm chia sẻ mẫu nên số câu khác số quan sát độc lập. Học liệu dùng 300 thẻ và 300 câu quiz từ các highlight tổng hợp. Mỗi lần chạy còn có 200 phép kiểm tra guard, 200 tổ hợp quyền và 200 lượt gọi công cụ mô phỏng. Nightly đo 1.002 hồ sơ học tập.

- `ai.rag.*` là phép đo hồi quy trên handbook. Giữ hard gate Recall@5 ≥0,90, MRR và grounded anchor ≥0,85, từ chối đúng ca âm, JSON/Mermaid/Office đạt 100%.
- `pipeline.raw_*` đo truy vấn gốc với FTS5 và vector song ngữ xác định từ văn bản, RRF và rerank. `pipeline.*` còn lại đo biến thể kiểm soát với từ điển song ngữ, tập ứng viên toàn khóa và ngưỡng cosine 0,8 cho độ đủ bằng chứng. Hai phép đo này dùng vector thử nghiệm và không đại diện cho embedding thương mại. Các ngưỡng đề xuất là soft gate trong thời gian hiệu chuẩn.
- `pipeline.development.*`, `pipeline.validation.*` và `pipeline.holdout.*` tách riêng số câu có đáp án, Recall@5 và tỷ lệ trả lời đúng kèm đủ nguồn, cho cả hai cấu hình. Đọc `details.rawMisses` để tìm các mã câu mà truy vấn gốc bỏ sót toàn bộ nguồn đúng trong top 5. So sánh trên cùng tập với cảnh báo khi giảm trên 2 điểm phần trăm và lỗi khi giảm trên 5 điểm sau khi có baseline.
- Recall@5 ≥95% cần ít nhất một nguồn liên quan trong top 5. Precision@5 ≥80% tính số nguồn đúng khác nhau chia 5, chỉ trên câu có ít nhất năm nguồn đúng. MRR ≥0,90 lấy trung bình nghịch đảo vị trí đúng đầu tiên, bỏ lỡ tính 0. nDCG@10 ≥0,90 dùng độ liên quan nhị phân chiết khấu theo log2, chuẩn hóa thứ hạng lý tưởng. Grounded anchor ≥95% kiểm tra đoạn trích nguyên văn ở kết quả đầu và đúng nguồn. Cross-language ≥90% dùng Recall@5 cho nhóm khác ngôn ngữ. Negative abstention ≥98% kiểm tra thiếu bằng chứng ở bước truy xuất.
- `answer.*` chấm bộ trích xuất số liệu xác định. Factual ≥95% cần đúng kết quả và đơn vị. Faithfulness ≥98% yêu cầu có thể tính lại từ các đoạn đã dẫn. Citation correctness ≥98% yêu cầu các nguồn dẫn đều đúng và không trùng. Completeness ≥95% yêu cầu đủ nguồn bắt buộc. Relevance ≥95% kiểm tra đơn vị và bằng chứng. Unsupported ≤2% đo đáp án có tuyên bố thiếu căn cứ. Correct abstention ≥95% và instruction following ≥98% kiểm tra quy ước từ chối, định dạng và citation.
- `materials.*` đo thẻ nguyên tử, quiz có duy nhất một đáp án, distractor khác nhau, giải thích đúng, summary bao phủ ý, cấu trúc mindmap và kế hoạch không vượt số phút. Đây là tiêu chí tự động trên dữ liệu tham chiếu. Đánh giá học liệu mở cần thêm thẩm định chuyên môn.

Xem [hướng dẫn Live và nghiên cứu](EVAL_STUDIES.vi.md) cho biến môi trường, schema, cách đọc chi phí, hiệu chuẩn, dữ liệu dọc và UX.

## Đối chiếu đề xuất và xử lý kết quả

Các tên dưới đây dùng được với `--suite=`. Khi điều tra, bắt đầu bằng lượt lọc nhỏ nhất tái hiện được lỗi. Sau khi sửa, chạy lại toàn bộ tier liên quan. Giữ bản JSON gốc để đối chiếu.

| Mục trong đề xuất | Suite và bằng chứng cần đọc | Khi có bất thường |
|---|---|---|
| 2.1 Kỹ thuật | `engineering-health`, `critical-mutation`, `repeated-tests` | Xem tên test lỗi, số test skip và mutant còn sống. Thử lại với `EVAL_SERIAL=1` nếu tiến trình hết bộ nhớ. Đừng tính test chưa chạy vào mẫu số |
| 2.2 Kiến trúc | `codebase-audit`, `plugin-contracts` | Xem đường phụ thuộc trong báo cáo AST, kiểm tra barrel và mapping trước và sau khi tháo plugin. Dùng số liệu JS ở Standard để phát hiện tăng tải client |
| 2.3 Chức năng | `critical-journeys`, `functional-e2e`, `study-core-offline` | Phân biệt lỗi build, API hoặc giao diện với lỗi lưu trạng thái. Trong bài offline, lỗi provider được chủ động tạo trong callback và khởi động lại được mô phỏng bằng mở lại DB |
| 2.4 Bảo mật | `sandbox`, `harness`, `privacy-matrix` | Dừng phát hành khi vi phạm phạm vi. Kiểm tra cả provider chính, sửa lỗi và dự phòng. Bài quyền dùng công cụ mô phỏng với wrapper thực. Bài Live chấm quyết định của model riêng |
| 2.5 Toàn vẹn | `durability`, `sovereignty`, `memory` | Tách lỗi nâng cấp, khôi phục ZIP, nhập bundle và nhập lặp. Xem chỉ số bảng thay đổi và lỗi khóa ngoại. Giữ bản gốc, tái hiện bằng DB tạm |
| 3.1–3.3 RAG | `document-ingestion`, `ai-quality-offline`, `rag-pipeline`, `ai-live-llm` | Kiểm tra thứ tự trích xuất, chunk, top 5, thứ hạng, nguồn dẫn rồi đáp án. Nếu truy vấn gốc kém nhưng có từ điển lại tốt, thử riêng từng thay đổi về từ khóa và số ứng viên. Hai thay đổi cùng lúc chưa chỉ ra nguyên nhân |
| 3.4–3.6 Học liệu và AI | `learning-materials`, `ai-quality-offline`, `ai-live-llm` và `eval:models` | Đối chiếu lỗi xác định, điểm judge, độ đồng thuận, số mẫu và chi phí. Bài Mermaid và Office kiểm tra cú pháp và đầu ra, cần xem mẫu để đánh giá chất lượng trình bày |
| 4 Học tập | `learner-model`, `learning-efficacy`, `pedagogy-v2`, `learner-cohorts`, `learner-study` | Kiểm tra nhãn thành thạo sai trước, sau đó đọc hiệu chuẩn, cỡ mẫu mỗi ngày và chuyển giao theo phương pháp học |
| 5 Độc lập | `epistemic`, `independent-study` | Đối chiếu tỷ lệ tự làm, xem đáp án và dùng gợi ý. Khi so sánh hai kỳ cần giữ độ khó tương đương |
| 6 Hiệu năng | `performance-micro`, `performance-runtime`, `scale`, `ai-live-llm` | Phân biệt thời gian mở DB, khởi động server, TTFB, TTFT và tổng thời gian model. Đo lại trong điều kiện tương đương khi vượt ngưỡng |
| 7 UX | `ux-a11y`, `ux-study` | Tra route, theme, kích thước và lỗi axe. Kiểm tra Tab chỉ xác nhận focus ban đầu. Dùng nghiên cứu tác vụ để đo mức hoàn thành thật |

### Ví dụ tra báo cáo bằng PowerShell

```powershell
$r = Get-Content -Raw -Encoding UTF8 .eval-results/latest-deep.json | ConvertFrom-Json
$r | Select-Object status, overallScore, hardGateFailures, regressionFailures
$r.coverage | Select-Object planned, completed, partial, missing, skippedGates, scoredWeight
$r.deltas | Where-Object { $_.status -in 'regressed','warn' }
$rag = $r.pillars.ai_quality.suites | Where-Object { $_.suiteId -eq 'rag-pipeline' }
$rag.metrics | Where-Object { $_.id -match 'raw_|validation' } | Format-Table id,value,unit,target
$rag.details.rawMisses | Select-Object -First 10
```

Nếu điểm tổng là 99,8 nhưng `coverage.missing` có `ai-live-llm`, có thể kết luận về phần offline đã đo. Không dùng mức điểm đó làm căn cứ chọn provider, tuyên bố lợi ích học tập hay phê duyệt phát hành. Mục 8–11 của đề xuất tương ứng với phần dữ liệu vàng, cách chấm, baseline và phạm vi chạy ở trên. Mục 12–13 dùng làm checklist để bổ sung ca lỗi thực tế và kiểm chứng lợi ích khi thêm chức năng.

## Bổ sung suite

Dùng `npm run scaffold:feature -- <feature-name>` khi tạo feature mới. Thay stub bằng gate thực, khai báo ngưỡng và hướng so sánh, đăng ký đồng nhất trong [index.ts](../evals/suites/index.ts) và [manifest.ts](../evals/suites/manifest.ts). Tránh dùng dữ liệu cá nhân. Với SQLite, dùng helper [isolated](../evals/core/isolated.ts) và reset kết nối ở cả hai đầu. Chạy test mục tiêu, Quick rồi các tier tương ứng với phạm vi thay đổi.
