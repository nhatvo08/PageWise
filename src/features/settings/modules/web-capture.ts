import { section, labels, choices } from "../feature-fields";

export const webCapture = section(
  "webCapture",
  "knowledge",
  47,
  labels(
    "Thu thập & đọc nội dung web",
    "Web capture & smart reader",
    "Tùy chỉnh cách trích xuất bài web, diễn đàn, mạng xã hội và lưu ảnh ngoại tuyến.",
    "Configure how web articles, forums, social posts, and offline images are captured and displayed."
  ),
  {
    webArchiveImages: {
      ...labels(
        "Lưu ảnh web cục bộ",
        "Archive web images locally",
        "Tự động tải ảnh trong bài viết, diễn đàn và bài Facebook về máy (tối đa 30 ảnh / 15 MB mỗi bài) để không bị mất ảnh khi link gốc hết hạn.",
        "Automatically store images from web pages, forums, and social posts locally (up to 30 images / 15 MB per document) so expired links never break."
      ),
      valueType: "boolean",
      defaultValue: true,
    },
    webMaxComments: {
      ...labels(
        "Số bình luận tối đa",
        "Max comments per thread",
        "Giới hạn số bình luận nổi bật trích xuất từ diễn đàn, Q&A hoặc bài mạng xã hội.",
        "Maximum number of notable comments extracted from forum threads, Q&A, or social posts."
      ),
      valueType: "number",
      defaultValue: 100,
      min: 10,
      max: 300,
      step: 10,
    },
    webMaxForumPages: {
      ...labels(
        "Số trang diễn đàn mặc định",
        "Default forum pages to fetch",
        "Số trang phân trang tối đa tự lấy thêm với diễn đàn như Voz, Tinhte, XenForo.",
        "Maximum paginated pages to follow on classic forums such as XenForo or vBulletin."
      ),
      valueType: "number",
      defaultValue: 1,
      min: 1,
      max: 5,
      step: 1,
    },
    webAiAutoTag: {
      ...labels(
        "Tự động phân loại thư mục & thẻ bằng AI",
        "AI auto-folder & auto-tagging",
        "Dùng AI để gợi ý thư mục và thẻ khi nhập URL (tốn lượng nhỏ token, luôn dự phòng tag theo tên miền).",
        "Use AI to suggest folders and tags when importing URLs (uses a small amount of tokens; falls back to domain tags)."
      ),
      valueType: "boolean",
      defaultValue: false,
    },
    webDefaultReaderMode: {
      ...labels(
        "Chế độ hiển thị web mặc định",
        "Default web reader view",
        "Chọn hiển thị thông minh theo thể loại (Social Card, Forum Thread, Article Hero) hoặc chế độ đọc tối giản.",
        "Display adaptive layouts by web type (Social Card, Forum Thread, Article Hero) or classic clean reader."
      ),
      valueType: "enum",
      defaultValue: "smart",
      enumOptions: choices(
        ["smart", "Hiển thị thông minh", "Smart view"],
        ["clean", "Đọc tối giản", "Clean reader"]
      ),
    },
  }
);
