# Tạo plugin cho Chat AI

## Thử trong một phút

1. Mở **Chat AI → Tùy chỉnh Chat AI → Plugin AI**. Bạn cũng có thể mở **Cài đặt → Công cụ & Quyền** trong nhóm Chat.
2. Chọn **Tạo từ mẫu** hoặc nhập [study.pagewise.json](examples/study.pagewise.json). Mẫu trong tệp có thêm công cụ định dạng gợi ý và một tài liệu tham chiếu.
3. Đọc nội dung, kiểm tra tên lệnh và phạm vi, chọn **Cài plugin**, sau đó bật công tắc trên thẻ plugin.
4. Bật công cụ không gian làm việc nếu muốn AI gọi công cụ tra cứu. Gõ `/study-quiz FSRS` trong Chat AI. Trong trình đọc, bật công cụ tác nhân nếu muốn AI có thể gọi tool.
5. Thử `/study-tutor RAG` để kích hoạt trực tiếp kỹ năng gia sư. Mở dòng hoạt động để xem mô hình có gọi `plugin_study_glossary` hay không.

Mỗi plugin thuộc về không gian làm việc của tài khoản hiện tại. Khi bạn sửa JSON và lưu, plugin tự tắt để bạn kiểm tra nội dung mới. Bật lại để sử dụng trong lượt chat tiếp theo. Thay đổi không hủy lượt đang chạy. Gỡ plugin sẽ xóa gói, giữ nguyên lịch sử chat và cấu hình MCP riêng.

## Cấu trúc tệp

Dùng JSON UTF-8 tối đa 128 KiB. Chỉ cần một trong ba danh sách `tools`, `skills`, `commands`. Ví dụ dưới đây chỉ thêm lệnh `/writing-review`.

```json
{
  "schemaVersion": 1,
  "id": "writing",
  "name": "Viết rõ hơn",
  "version": "1.0.0",
  "description": "Rà soát văn bản tiếng Việt.",
  "commands": [
    {
      "slug": "review",
      "name": "Đọc lại",
      "description": "Chỉ ra câu khó hiểu và gợi ý cách sửa.",
      "promptTemplate": "Chọn ba câu khó hiểu nhất và đề xuất cách viết rõ hơn.\n\n{{input}}"
    }
  ]
}
```

| Trường | Quy ước |
| --- | --- |
| `schemaVersion`, `version` | Định dạng hiện tại là `1`. Phiên bản gói có ba phần số như `1.0.0`. |
| `id` | 1–16 chữ thường ASCII và chữ số, bắt đầu bằng chữ. Không thể đổi khi sửa gói. Dùng ID khác để cài bản sao. |
| `surfaces` | Danh sách gồm `standalone` cho chat độc lập và chat nhanh, `reader` cho trình đọc. Bỏ qua để dùng cả hai. |
| `commands` | Tối đa 12 lệnh. `{{input}}` nhận phần sau lệnh. Nếu thiếu biến này, nội dung được nối vào cuối. Trường `skill` trỏ đến slug của một kỹ năng cùng gói. |
| `skills` | Tối đa 6 kỹ năng. Mỗi kỹ năng có `slug`, `name`, `description`, `instructionsMarkdown` và tối đa 8 mục `references` gồm `path`, `content`. Đường dẫn chỉ là tên để tra cứu trong gói. |
| `tools` | Tối đa 8 công cụ. Tên công cụ cục bộ có 1–32 chữ thường ASCII, chữ số hoặc dấu gạch dưới, bắt đầu bằng chữ. |

Lệnh và kỹ năng có chung quy ước `/<id>-<slug>`. Slug dài 1–30 ký tự, bắt đầu bằng chữ thường ASCII, phần còn lại dùng chữ thường ASCII, số và dấu gạch ngang. Lệnh sẵn có và lệnh tự tạo được ưu tiên khi trùng tên. Mỗi kỹ năng tự tạo một lệnh, nên hãy dùng slug khác cho lệnh có mẫu riêng.

## Công cụ và quyền

- **lookup** tra khóa `key` trong `entries` của gói, bỏ khoảng trắng hai đầu và không phân biệt hoa thường. Ghi rõ những khóa có thể dùng trong mô tả.
- **template** nhận chuỗi `input` và thay mọi `{{input}}` trong `template`. Cả hai loại cục bộ có tên `plugin_<id>_<name>` khi mô hình gọi.
- **mcp** bổ sung hướng dẫn sử dụng và ưu tiên một tool từ máy chủ MCP đã cấu hình trong **Công cụ & Quyền**. Ví dụ với máy chủ có slug `school` và tool `search`, thêm `{"kind":"mcp","name":"mcp_school_search","description":"Tìm tài liệu trong danh mục học phần."}`. Giữ nguyên tên đã chuẩn hóa của PageWise, bao gồm tiền tố `mcp_`. Nếu kết nối đang tắt, không phản hồi hoặc danh sách cho phép loại trừ công cụ, plugin không thể gọi nó. Khi tắt plugin, kết nối MCP vẫn hoạt động theo cấu hình riêng.

Mô hình tự quyết định gọi tool dựa trên mô tả, yêu cầu và giới hạn công cụ của nhà cung cấp. Khi công cụ bị tắt hoặc model không hỗ trợ gọi hàm, lệnh và hướng dẫn kỹ năng gọi trực tiếp vẫn hoạt động. Việc tải thêm tài liệu qua `read_skill_reference` cần quyền dùng công cụ.

Chỉ bật gói từ nguồn bạn tin tưởng. Nội dung hướng dẫn, tham chiếu và kết quả tool có thể được gửi đến nhà cung cấp AI. Không đặt khóa API hay thông tin riêng tư trong tệp xuất. Định dạng này không chạy JavaScript, lệnh shell hoặc cài máy chủ MCP từ JSON.

## Kiểm tra khi phát triển

- `npm test -- tests/chat-plugins.test.ts` kiểm tra manifest, vòng đời, phạm vi, lệnh và quyền khi AI gọi tool.
- Sau `npm run build`, chạy `node scripts/smoke-chat-plugins.mjs` để kiểm tra giao diện bằng Edge headless với tài khoản và SQLite tạm. Có thể đặt biến `PW_BROWSER_CHANNEL` cho trình duyệt Chromium tương thích.
