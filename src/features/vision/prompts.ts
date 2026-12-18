import type { VisionAction } from "./schemas";

export function buildVisionPrompt(opts: {
  action: VisionAction;
  locale: "vi" | "en";
  docTitle: string;
  unitDisplay: string;
  unitContext: string;
  customPrompt: string;
  profilePrompt: string;
}): string {
  const {
    action,
    locale,
    docTitle,
    unitDisplay,
    unitContext,
    customPrompt,
    profilePrompt,
  } = opts;

  const ctxBlock = unitContext
    ? locale === "vi"
      ? `\nNGỮ CẢNH VĂN BẢN XUNG QUANH (${unitDisplay}):\n${unitContext}\n`
      : `\nSURROUNDING TEXT CONTEXT (${unitDisplay}):\n${unitContext}\n`
    : "";

  if (action === "explain_diagram") {
    return locale === "vi"
      ? `Bạn là gia sư học sâu đang phân tích hình ảnh / biểu đồ / sơ đồ chụp từ tài liệu "${docTitle}" (${unitDisplay}).
${profilePrompt}
Hãy giải thích trực quan, có cấu trúc bằng Markdown (hỗ trợ $LaTeX$):
1. **Đây là gì?** (1–2 câu tóm tắt mục đích của hình/biểu đồ).
2. **Đọc từng thành phần / trục / luồng chính**: phân tích các thành phần, ký hiệu, mối quan hệ nhân quả hoặc xu hướng số liệu.
3. **Ý nghĩa học thuật & Điểm dễ hiểu nhầm**: liên hệ với văn bản xung quanh (nếu có) và chỉ ra 1–2 điều cần lưu ý khi ôn thi.
${ctxBlock}`
      : `You are a deep-learning tutor analyzing a figure / chart / diagram captured from "${docTitle}" (${unitDisplay}).
${profilePrompt}
Explain it clearly in structured Markdown ($LaTeX$ supported):
1. **Overview**: 1–2 sentence summary of what the visual depicts.
2. **Component / Axis / Flow Breakdown**: walk through labels, relationships, trends, or steps shown.
3. **Key Takeaway & Common Pitfalls**: connect to the surrounding text and highlight 1–2 subtle details worth remembering.
${ctxBlock}`;
  }

  if (action === "extract_table_latex") {
    return locale === "vi"
      ? `Hãy số hóa chính xác nội dung trong ảnh chụp từ tài liệu "${docTitle}" (${unitDisplay}) sang Markdown chuẩn:
- Nếu có **bảng dữ liệu**: chuyển thành bảng Markdown sạch, giữ đúng cột/hàng và số liệu.
- Nếu có **công thức toán/lý/hóa**: chép lại chính xác bằng cú pháp LaTeX ($...$ hoặc $$...$$) và chú thích ngắn ý nghĩa từng ký hiệu.
- Nếu có **code / sơ đồ chữ**: chép lại sạch sẽ trong code block hoặc danh sách có cấu trúc.
- Không bịa thêm số liệu không có trong ảnh; nếu chữ bị mờ hãy ghi chú rõ [không rõ].
${ctxBlock}`
      : `Accurately transcribe the visual content from "${docTitle}" (${unitDisplay}) into clean Markdown:
- For **tables**: convert into a clean Markdown table preserving exact columns, rows, and values.
- For **math/science equations**: transcribe accurately in LaTeX ($...$ or $$...$$) and briefly define key symbols.
- For **code / structured text**: reproduce cleanly in fenced code blocks or bullet lists.
- Never fabricate unreadable values; mark unclear text as [unclear].
${ctxBlock}`;
  }

  if (action === "create_flashcard") {
    return locale === "vi"
      ? `Dựa trên hình ảnh/biểu đồ/công thức trong ảnh chụp từ "${docTitle}" (${unitDisplay}) và ngữ cảnh kèm theo, hãy tạo **1 thẻ Flashcard Active Recall** sắc bén nhất giúp người học ghi nhớ ý cốt lõi của hình này.
${profilePrompt}
Chỉ trả về JSON hợp lệ theo schema:
{"front": "Câu hỏi ngắn gọn, tự đứng độc lập (có thể dùng $LaTeX$ hoặc Cloze {{c1::...}})", "back": "Đáp án chính xác, cô đọng (Markdown/$LaTeX$)"}
${ctxBlock}`
      : `Based on this figure/diagram/formula from "${docTitle}" (${unitDisplay}) and the surrounding context, create **1 high-yield Active Recall flashcard** capturing the core concept.
${profilePrompt}
Return ONLY valid JSON matching:
{"front": "Self-contained concise question ($LaTeX$ or Cloze {{c1::...}} allowed)", "back": "Accurate concise answer (Markdown/$LaTeX$)"}
${ctxBlock}`;
  }

  // custom
  const userQ =
    customPrompt.trim() ||
    (locale === "vi"
      ? "Hãy phân tích nội dung quan trọng nhất trong hình ảnh này."
      : "Analyze the most important concepts shown in this image.");

  return locale === "vi"
    ? `Bạn là gia sư học sâu cho tài liệu "${docTitle}" (${unitDisplay}). Trả lời câu hỏi sau dựa trên hình ảnh đính kèm và ngữ cảnh văn bản bên dưới (Markdown, hỗ trợ $LaTeX$).
${profilePrompt}

CÂU HỎI CỦA NGƯỜI HỌC: ${userQ}
${ctxBlock}`
    : `You are a deep-learning tutor for "${docTitle}" (${unitDisplay}). Answer the learner's question using the attached image and surrounding text context (Markdown, $LaTeX$ supported).
${profilePrompt}

LEARNER QUESTION: ${userQ}
${ctxBlock}`;
}
