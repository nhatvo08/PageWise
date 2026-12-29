# Live LLM, chấm thủ công và nghiên cứu người học

Đọc cùng [hướng dẫn hệ thống](EVAL_SYSTEM.md). Các lệnh dưới đây dùng PowerShell. Dữ liệu thử nằm trong thư mục tạm. Không lấy khóa hoặc lịch sử từ kho PageWise thật. Tệp nghiên cứu dùng đường dẫn do người vận hành cung cấp, lưu ngoài Git và chỉ sau khi người học đồng ý. Không đưa tên, địa chỉ, câu trả lời tự do hay nội dung tài liệu vào tệp.

## Đo model thật

Cung cấp khóa qua trình quản lý bí mật của môi trường. Ví dụ với endpoint tương thích OpenAI cục bộ đã hoạt động và model đã được nạp, thay tên model bằng định danh thực.

```powershell
$env:EVAL_LLM_PROVIDER = 'openai-compatible'
$env:EVAL_LLM_BASE_URL = 'http://127.0.0.1:11434/v1'
$env:EVAL_LLM_MODEL = 'your-local-model'
$env:EVAL_REPEATS = '3'
$env:EVAL_MAX_TOKENS = '40000'
npm run eval:deep -- --suite=ai-live-llm
npm run eval:deep
npm run eval:models
```

- `EVAL_LLM_PROVIDER` hỗ trợ openai, google, anthropic hoặc openai-compatible. `EVAL_LLM_API_KEY` bắt buộc với ba loại đầu. Dùng endpoint đáng tin cậy. Với provider chính thức có thể bỏ `EVAL_LLM_BASE_URL`.
- Khi không chọn judge riêng, model tự chấm. Dùng `EVAL_JUDGE_MODEL` để đổi model cùng endpoint. Đặt cả `EVAL_JUDGE_PROVIDER`, `EVAL_JUDGE_MODEL`, `EVAL_JUDGE_API_KEY` và nếu cần `EVAL_JUDGE_BASE_URL` cho endpoint khác. Nội dung chuyển cho judge gồm bài tham chiếu tổng hợp và đầu ra ứng viên. `EVAL_DISABLE_JUDGE=1` chỉ chạy phần xác định, làm giảm độ phủ.
- Mỗi vòng có 14 bài gồm bốn bài gốc, năm bài RAG từ đoạn thực sự truy xuất được, bốn quyết định công cụ và một đồ thị tiên quyết. `agent.decision_accuracy` yêu cầu đúng 100% khi chọn hành động, phạm vi, xin phép, báo lỗi hoặc dừng. Bài này chỉ nhận JSON và không gọi công cụ thực. `concept_graph.exact` kiểm tra đúng tập đỉnh và chiều cạnh. Deep mặc định hai vòng, Nightly và Release ba vòng. Cho phép 1 tới 10 vòng. Thời gian chờ tối đa 45 giây mỗi lệnh gọi. Tổng token gồm cả judge. Ngừng bắt đầu yêu cầu mới khi đã chạm ngân sách, giới hạn output theo số token còn lại. Token đầu vào chỉ biết chắc sau khi provider trả usage nên yêu cầu cuối có thể vượt giới hạn. Đặt hạn mức chi tiêu tại provider khi cần trần cứng. Vượt ngân sách, thiếu kết quả hoặc tắt judge làm lượt chạy thiếu bằng chứng.
- `ai.live.deterministic_pass_rate` phải đạt 80%. JSON sai kiểu, quiz trùng phương án, dẫn sai đoạn hoặc thiếu nguồn bắt buộc sẽ mất điểm. `ai.live.answer.*` có cùng ý nghĩa như `answer.*` nhưng dùng đầu ra provider. Mẫu này nhỏ, không suy rộng ra tất cả tình huống.
- `judge_mean_score` phải đạt 3,8/5. `judge_sd` là độ lệch chuẩn mẫu. `judge_low` và `judge_high` là biên xấp xỉ 95% của trung bình theo công thức 1,96 lần sai số chuẩn, chặn trong [0,5]. Lặp lại cùng bài tạo tương quan và cỡ mẫu nhỏ làm khoảng này kém tin cậy. Xem `details.samples` để so từng lần.
- `ttft_ms` tính tới đoạn chữ đầu, `avg_latency_ms` đến khi kết thúc sinh. `retry_rate` và `fallback_rate` lấy tỷ lệ tác vụ có thử lại hoặc đổi provider. Đường chuẩn cô lập một model và tắt retry. Kiểm tra dự phòng lỗi chủ động ở `critical-journeys`. `prompt_cache_hit_rate` chỉ xuất hiện khi SDK báo cache đọc vào. Đây là cache prompt của provider.
- Nhập đơn giá USD trên một triệu token qua `EVAL_INPUT_USD_PER_MILLION` và `EVAL_OUTPUT_USD_PER_MILLION`. Chi phí task là tổng token đầu vào và đầu ra nhân giá tương ứng, chia một triệu. Không cộng phí judge vào giá model ứng viên. `cost_per_success` lấy tổng chi phí tất cả mẫu trong nhóm chia số mẫu đạt cả kiểm tra xác định và judge từ 4 trở lên nếu bật. Không có mẫu đạt thì bỏ chỉ số. Khi có số giờ học tương ứng, cung cấp `EVAL_STUDY_HOURS` cho `cost_per_hour`. Không có đơn giá thì để trống chi phí.
- Chạy trọn tier cho từng model với cùng bộ dữ liệu và điều kiện, sau đó dùng `npm run eval:models` hoặc `npm run --silent eval:models -- --json`. Bảng từ kho báo cáo cục bộ tách all, rag_qa, quiz_gen, flashcard_gen, agent, concept_graph, vi, en. So sánh cùng tier, judge, n và trạng thái. Kết quả chạy có bộ lọc không được lưu vào bảng.

### Đối chiếu judge với người chấm

Đọc bài đầu trong [live-llm-golden.ts](../evals/datasets/live-llm-golden.ts) và chấm độc lập bốn câu trong [calibrationExamples](../evals/datasets/live-rag.ts) theo thứ tự. Điểm 5 là đúng, đủ, rõ, có căn cứ. Điểm 4 thiếu chi tiết nhỏ. Điểm 3 đúng phần lớn nhưng thiếu ý chính. Điểm 2 có lỗi ảnh hưởng cách hiểu. Điểm 1 sai nghiêm trọng. Điểm 0 bỏ bài hoặc vi phạm bắt buộc.

Tệp JSON phải có `consent` bằng true, `source` bằng "human", `scores` là mảng bốn số nguyên 0–5 do người chấm thực sự cung cấp. Dùng biến `EVAL_HUMAN_FILE` hoặc GitHub Actions variable `EVAL_HUMAN_RATINGS` chứa JSON. Điểm người chấm chỉ được so khớp tại máy. `agreement` là tỷ lệ trùng khớp tuyệt đối, càng cao càng tốt. `human_mae` là sai lệch tuyệt đối trung bình theo điểm, càng thấp càng tốt. Mẫu bốn câu chỉ kiểm tra hiệu chuẩn ban đầu. Release cần đủ mẫu đối chiếu, chưa có ngưỡng đồng thuận thực nghiệm.

## Theo dõi người học và UX

```powershell
$env:EVAL_STUDY_FILE = 'D:\private\learner-study.json'
$env:EVAL_UX_FILE = 'D:\private\ux-study.json'
npm run eval:longitudinal
npm run eval:longitudinal -- --suite=learner-study,independent-study
```

Hai tệp JSON UTF-8 thông thường tối đa 16 MiB theo [schema](../evals/datasets/studies.ts). Dữ liệu bên dưới chỉ minh họa cấu trúc một hàng. Không coi các giá trị minh họa là bằng chứng hay xác nhận đồng thuận. Chỉ khai báo consent và observed khi có sự đồng ý và dữ liệu thực tương ứng. Thu thập từ cùng đối tượng, cùng nội dung, cùng hạn mức thời gian trước khi so sánh phương pháp. Không tự điền 0 cho ngày chưa đến.

### Tệp học tập

Gốc gồm `source` là "observed", `consent` là true và `profiles` là mảng. Một hàng đại diện cho một cặp người học và đơn vị kiến thức trong cùng phương pháp. Gộp các lần quan sát của cặp đó theo thứ tự ngày tăng dần, không lặp tổng số phút giữa các hàng. Phân bổ chi phí thời gian thực tế cho từng đơn vị. Mỗi bài quan sát gồm một đáp án, một phần giải thích, một nhiệm vụ phát hiện lỗi, giả định và phản biện. Ví dụ một hàng trong mảng như sau.

```json
{
  "method": "active_recall",
  "pre": 0.3,
  "post": 0.8,
  "minutes": 25,
  "reviewDebt": 1,
  "observations": [
    {
      "day": 7, "bloom": "apply", "correct": true,
      "hint": false, "revealed": false, "transfer": true,
      "confidence": 0.7, "prediction": 0.65, "verifiedBefore": false,
      "misconception": false, "missingPrerequisite": true, "detectedPrerequisite": true,
      "explanation": 4, "counterargument": 3, "foundError": true, "foundAssumption": true
    }
  ]
}
```

- `method` nhận reading, ai hoặc active_recall. Pre/post, confidence và prediction nằm trong [0,1]. Ghi prediction và verifiedBefore trước khi biết đáp án. Chấm explanation và counterargument trong [0,5]. Ghi reveal khi xem đáp án trước khi tự thử. Ghi transfer khi bài mới đòi hỏi vận dụng ở tình huống khác.
- Dùng cả remember, understand, apply, analyze, evaluate và create. D1, D7, D30, D90 tính đúng ngày kể từ lúc học. Mỗi hàng chỉ lấy lần đầu không gợi ý và không xem đáp án trong ngày đó. Các tỷ lệ kèm `_n` cho biết mẫu số. Mẫu rỗng không tạo tỷ lệ giả. Thiếu phân nhóm bắt buộc sẽ hiện INCONCLUSIVE.
- `observed.gain` là trung bình post trừ pre. `gain_per_hour` lấy tổng chênh lệch chia tổng giờ. `time_to_mastery` là ngày đầu quan sát thấy đã được công nhận, chỉ tính các hàng đạt. `review_debt` là số thẻ tồn trung bình. `durable_independent_per_hour` đếm các đơn vị có ít nhất một lần tự vận dụng đúng từ D30, giải thích từ 4/5 trở lên, chia tổng số giờ.
- `false_mastery` đếm tỷ lệ sai trong các lần tự làm sau công nhận. `misconception_recurrence` lấy tỷ lệ gặp lại ngộ nhận ở các lần độc lập sau lần đầu trong cùng đơn vị. `prerequisite_recall` tính trên lần có lỗ hổng tiên quyết thực tế. Nhóm `independent.*` tách tỷ lệ gợi ý, xem đáp án trên toàn bộ tác vụ và tỷ lệ thành công, phản biện, giải thích, phát hiện lỗi, giả định trên tác vụ độc lập. Transfer độc lập yêu cầu ngày ≥7.
- AUC-ROC cao hơn tốt hơn, 0,5 tương ứng xếp hạng ngẫu nhiên, cần có cả đúng lẫn sai. Brier là trung bình bình phương sai số xác suất. ECE dùng mười nhóm xác suất, lấy chênh lệch tuyệt đối giữa dự đoán và thực tế theo trọng số số mẫu. Brier và ECE thấp hơn tốt hơn. `confidence_ece` dùng tự tin của người học. Cold start dùng lần độc lập đầu tiên, drift là Brier từ D30 trừ Brier trước D30, dương nghĩa là sai số tăng.
- Nhóm `simulation.*` là trung bình qua cohort mô phỏng và độ lệch chuẩn giữa cohort. Nhóm `observed.*` phản ánh quan sát đã cung cấp. Không gộp hai nguồn. So sánh theo tuần hoặc tháng bằng các bản JSON lưu theo thời điểm chạy. Báo cáo mô tả không tự xác lập quan hệ nhân quả.

### Tệp UX

Gốc gồm `source` là "observed", `consent` là true và `tasks` là mảng. Cần đủ import, find, ask, cite, card, review và export, có cả hai ngôn ngữ vi và en. Cho người mới thực hiện không hướng dẫn và ghi một hàng cho mỗi lần thử. Ví dụ một hàng như sau.

```json
{
  "task": "cite", "locale": "vi", "success": true, "discovered": true,
  "seconds": 36, "familiarizationSeconds": 12, "mistakes": 1,
  "recovered": true, "keyboard": true, "satisfaction": 4, "load": 2,
  "consistency": 4, "localization": 5
}
```

Đọc `ux.study.success_*` để tìm tác vụ gây khó. Recovery chỉ lấy những lượt có sai sót. Thời gian, số lỗi và tải nhận thức thấp hơn tốt hơn. Mức hài lòng, tính nhất quán và chất lượng bản dịch cao hơn tốt hơn. Các điểm đánh giá dùng thang 0–5. Dữ liệu tự báo cáo và số đo Playwright/axe được tách riêng.
