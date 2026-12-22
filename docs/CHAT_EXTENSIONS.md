# PageWise Extension Studio

Mở **Chat → Tùy chỉnh Chat AI → Extension Studio** hoặc **Cài đặt → Chat → Công cụ & Quyền**. Chọn **Tạo bằng AI** để mở cuộc trò chuyện mới với `/extension-architect`. Mô tả việc cần làm rồi gửi. Nhà cung cấp AI cần hỗ trợ gọi công cụ.

## Từ bản nháp đến lần chạy đầu tiên

1. Yêu cầu AI tạo công cụ JavaScript tính lãi kép, tự thử với vốn 100, lãi suất 10% và 2 năm, rồi tạo lệnh `/compound` nhận `--rate` và `--years`.
2. Xem mã, phạm vi, quyền, kết quả thử và bản cũ nếu có. Duyệt công cụ trước, rồi duyệt lệnh. **Lưu dạng tắt** cho phép xem lại trong Studio. Khi tính năng tự duyệt tắt, AI chỉ có thể đề xuất.
3. Gõ `/compound ` để mở biểu mẫu, hoặc nhập `/compound --rate=10 --years=2`. Kết quả kỳ vọng với vốn 100 là 121. Công cụ đã bật có hiệu lực từ lượt kế tiếp.
4. Để thử thủ công, mở **Công cụ → Thêm mới → Mã nguồn và cấu hình JSON** và dán ví dụ bên dưới. Quay lại **Chỉnh sửa** để dùng khu vực chạy thử.

```json
{
  "slug": "compound",
  "name": "Lãi kép",
  "kind": "js_sandbox",
  "inputSchema": {
    "type": "object",
    "properties": {
      "rate": { "type": "number" },
      "years": { "type": "integer", "minimum": 0 }
    },
    "required": ["rate", "years"]
  },
  "config": {
    "code": "return Math.round(100 * (1 + args.rate / 100) ** args.years)"
  }
}
```

Trong **Lệnh & quy trình**, dùng mẫu sau để gọi công cụ vừa tạo.

```json
{
  "slug": "compound",
  "name": "Tính lãi kép",
  "mode": "workflow",
  "argsSchema": {
    "properties": {
      "rate": { "type": "number" },
      "years": { "type": "integer", "minimum": 0 }
    },
    "required": ["rate", "years"]
  },
  "steps": [
    {
      "id": "calc",
      "kind": "tool_call",
      "tool": "compound",
      "args": { "rate": "{{input.rate}}", "years": "{{input.years}}" }
    },
    {
      "id": "answer",
      "kind": "js_transform",
      "code": "return {balance: args.steps.calc.output}"
    }
  ]
}
```

## Phạm vi và dữ liệu

- Các mục cùng slug được chọn theo thứ tự trợ lý, dự án, toàn cục. Gói v2 áp dụng phạm vi của gói cho các thành phần. Mục độc lập được ưu tiên khi trùng slug ở cùng phạm vi. Dùng slug riêng để tránh trùng lệnh mặc định.
- Lệnh nhận cờ `--key=value`, `--key value` và đối số vị trí. Dùng dấu nháy kép cho chuỗi chứa khoảng trắng. Trong mẫu prompt, `{{input}}` là phần văn bản tự do và `{{args.key}}` là giá trị đã kiểm tra. `runtimeOverrides` nhận `providerId`, `model` và `enabledTools` trong một lượt.
- Bước `tool_call` dùng slug. Trong biểu mẫu của bước tiếp theo, `{{steps.calc.output}}` giữ kiểu dữ liệu nếu chiếm toàn bộ giá trị. `branch` so sánh `condition` với `equals`, sau đó nhảy tới ID phía sau theo `then` hoặc `else`. `sub_prompt` gọi model đang chọn và có thể phát sinh chi phí. Mỗi quy trình có tối đa 24 bước khai báo, 48 bước tính cả lồng nhau và 6 cấp.
- Kỹ năng hỗ trợ `triggers.keywords`, `regex`, `fileKinds`, `projectIds`, `assistantIds` và `boundToolIds`. Các hook chạy theo thứ tự ưu tiên tăng dần. Với hook JavaScript, `args` là dữ liệu sự kiện và `return` trả lại giá trị đã chỉnh. Khi có hook sau phản hồi, PageWise đợi xử lý xong mới hiển thị nội dung.
- JavaScript dùng thân hàm đồng bộ với `return`. Khi chạy trong chat có thể dùng `workspace.list()`, `readText`, `readCsv`, `readJson` và `writeOutput`. Chạy thử dùng workspace tạm trong bộ nhớ. Sandbox dùng cơ chế hiện có của PageWise và giới hạn thời gian. Chỉ cài mã đã kiểm tra từ nguồn tin cậy.

## Quyền truy cập

- **Tự duyệt** và **CLI** mặc định tắt. Tự duyệt chỉ áp dụng cho các đề xuất đủ điều kiện an toàn. Gói plugin, hook, tác vụ mạng và shell vẫn cần xem xét. Khi cài từ thư viện, mở gói để xem và bật.
- Nhập khóa ở **Khóa bí mật**, khai báo tên miền chính xác và dùng `{{secret.DEMO_API_KEY}}` trong cấu hình HTTP. Không dán giá trị khóa vào JSON, lệnh, mã hoặc chat. Chỉ chọn tên miền đáng tin cậy. Cả công cụ và khóa đều phải cho phép đích đến. Khóa được mã hóa trong SQLite. Bản xuất plugin chỉ chứa khai báo khóa.
- HTTP dùng dữ liệu `config.mock` khi AI tự thử. Trong Playground, chọn gửi HTTP thật để kiểm tra API và khóa. Không theo chuyển hướng. Tùy chọn máy chủ `PAGEWISE_ALLOW_LOCAL_HTTP=1` chỉ mở loopback trên bản cục bộ. MCP dùng kết nối đã cấu hình và quyền của tên tool gốc.
- CLI chạy chương trình với mảng đối số riêng, mặc định 15 giây và tối đa 64 KiB đầu ra. Mỗi dòng trong trình sửa argv là một đối số. Lệnh có đối số biến luôn yêu cầu xác nhận. Lệnh có thể thay đổi tệp bằng quyền của tiến trình PageWise. Chỉ thêm chương trình cần thiết vào danh sách cho phép. CLI bị khóa khi `PAGEWISE_PUBLIC=1`, `PAGEWISE_CLOUD_MODE=1` hoặc `PAGEWISE_ENABLE_LOCAL_MCP=0`.
- Nếu một bước cần duyệt, quy trình dừng ở thẻ xác nhận. Thẻ CLI hiển thị kết quả chạy sau khi duyệt. Kiểm tra kết quả trước khi tiếp tục công việc.

## Đồng bộ và chia sẻ

Chọn các mục ở từng thẻ, rồi vào **Plugin & thư viện** để đóng gói. Chọn thư mục trong **Quyền và thư mục**. Mặc định là `<PAGEWISE_DATA_DIR>/plugins/`. Có thể chọn `.pagewise/plugins/` bên dưới thư mục làm việc của PageWise.

Dùng `<id>.pagewise.json` hoặc `<id>/plugin.json` kèm `skills/<slug>.md` và `tools/<slug>.js`. Các tệp rời thay thế nội dung cùng slug. Đồng bộ chạy khi bấm nút. Một tệp sai làm hủy toàn bộ lần nhập. Gói mới hoặc đã sửa được lưu dạng tắt. Xuất có thể ghi đè tệp trùng tên. Plugin v1 tiếp tục dùng trình quản lý riêng trong thẻ Plugin.

## Kiểm tra tích hợp

Sau `npm run check` và `npm run build`, chạy `node scripts/smoke-extensions.mjs`. Kịch bản tạo dữ liệu tạm, dùng máy chủ AI tương thích OpenAI mô phỏng tại loopback và Chromium của Playwright. Đặt `CHROMIUM_EXECUTABLE_PATH` nếu dùng bản Chromium có sẵn. Kịch bản kiểm tra nâng cấp SQLite, thẻ duyệt, form lệnh, Reader, khóa HTTP giả, Git, đồng bộ và chuyển sang Extension Architect.
