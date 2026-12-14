export function buildDraftFromUnitPrompt(opts: {
  locale: "vi" | "en";
  docTitle: string;
  unitDisplay: string;
  profilePrompt: string;
  sourceBlock: string;
  hlBlock: string;
}): string {
  const { locale, docTitle, unitDisplay, profilePrompt, sourceBlock, hlBlock } =
    opts;
  if (locale === "vi") {
    return `Hãy soạn một bản nháp ghi chú học tập cô đọng, có cấu trúc Markdown rõ ràng (hỗ trợ $LaTeX$) cho tài liệu "${docTitle}" tại ${unitDisplay}.
${profilePrompt}
Cấu trúc gợi ý:
- **Ý cốt lõi**: 3–5 ý quan trọng nhất kèm trích dẫn [[unit:SỐ|NHÃN]].
- **Khái niệm / Công thức cần nhớ**: định nghĩa ngắn gọn.
- **Câu hỏi tự kiểm tra**: 2 câu hỏi ngắn để người học tự đối chiếu sau khi đọc.
Chỉ trả về nội dung Markdown sạch, không thêm lời mở đầu.

NỘI DUNG MỤC ĐANG ĐỌC:
${sourceBlock}${hlBlock}`;
  }

  return `Draft a crisp, structured study note in Markdown ($LaTeX$ supported) for "${docTitle}" at ${unitDisplay}.
${profilePrompt}
Structure:
- **Core Ideas**: 3–5 key takeaways with exact [[unit:NUMBER|LABEL]] citations.
- **Key Terms / Formulas**: concise definitions.
- **Self-Check Questions**: 2 quick questions for active recall.
Return ONLY clean Markdown with no preamble.

SECTION CONTENT:
${sourceBlock}${hlBlock}`;
}

export function buildRefineOrSummarizePrompt(opts: {
  action: "refine" | "summarize";
  locale: "vi" | "en";
  docTitle: string;
  profilePrompt: string;
  noteText: string;
}): string {
  const { action, locale, docTitle, profilePrompt, noteText } = opts;

  if (action === "refine") {
    return locale === "vi"
      ? `Bạn là biên tập viên ghi chú học tập cho tài liệu "${docTitle}".
${profilePrompt}
Hãy chuẩn hóa, sắp xếp lại cấu trúc Markdown cho rõ ràng, mạch lạc, sửa lỗi diễn đạt nhưng TUYỆT ĐỐI giữ nguyên mọi ý chính, công thức LaTeX ($...$), code block và các thẻ trích dẫn dạng [[unit:SỐ|NHÃN]] nếu có.
Chỉ trả về nội dung Markdown đã chuẩn hóa, không thêm lời chào hay giải thích thừa.

GHI CHÚ GỐC:
${noteText}`
      : `You are a study note editor for "${docTitle}".
${profilePrompt}
Polish, structure cleanly in Markdown, and clarify the note below while PRESERVING all core ideas, LaTeX math ($...$), code blocks, and [[unit:NUMBER|LABEL]] citation tags if present.
Return ONLY the refined Markdown content without preamble.

ORIGINAL NOTE:
${noteText}`;
  }

  return locale === "vi"
    ? `Hãy tóm gọn ghi chú học tập dưới đây từ tài liệu "${docTitle}" thành các gạch đầu dòng cô đọng, dễ ôn tập nhanh (bằng Markdown). Giữ lại các thẻ trích dẫn [[unit:SỐ|NHÃN]] nếu có. Chỉ trả về nội dung Markdown.
${profilePrompt}

GHI CHÚ GỐC:
${noteText}`
    : `Condense the study note below from "${docTitle}" into crisp, high-yield Markdown bullet points for quick review. Preserve any [[unit:NUMBER|LABEL]] tags. Return ONLY the summarized Markdown.
${profilePrompt}

ORIGINAL NOTE:
${noteText}`;
}

export function buildFeynmanCheckPrompt(opts: {
  locale: "vi" | "en";
  docTitle: string;
  profilePrompt: string;
  contextBlock: string;
  noteText: string;
}): string {
  const { locale, docTitle, profilePrompt, contextBlock, noteText } = opts;
  if (locale === "vi") {
    return `Bạn là gia sư học sâu theo phương pháp Feynman cho tài liệu "${docTitle}".
${profilePrompt}
Hãy đối chiếu GHI CHÚ CỦA NGƯỜI HỌC với NGỮ CẢNH GỐC TỪ TÀI LIỆU để đánh giá mức độ hiểu bài.

QUY TẮC BẮT BUỘC:
1. Chỉ trả về một đối tượng JSON hợp lệ (không bọc markdown fence) theo đúng schema sau:
{
  "score": 82,
  "verdict": "Hiểu khá chắc các ý lõi, cần bổ sung 1 cơ chế quan trọng",
  "feedbackMarkdown": "Nội dung nhận xét bằng Markdown..."
}
2. Trong "feedbackMarkdown", chia rõ 3 mục ngắn gọn:
   - **Điểm bạn đã nắm vững**: những ý người học diễn giải đúng.
   - **Điểm còn thiếu hoặc dễ hiểu nhầm**: chỉ rõ chỗ thiếu/sai so với sách và chèn trích dẫn nguồn chính xác dạng [[unit:SỐ|NHÃN]] (ví dụ [[unit:5|Trang 5]]).
   - **Câu hỏi tự kiểm tra (Feynman)**: 1–2 câu hỏi ngắn để người học tự củng cố lại.
3. Không bịa đặt số trang; chỉ dùng unitIndex và unitLabel có trong NGỮ CẢNH GỐC.

NGỮ CẢNH GỐC TỪ TÀI LIỆU:
${contextBlock || "(Không tìm thấy đoạn trích khớp trực tiếp — hãy nhận xét dựa trên tính logic và độ rõ ràng của ghi chú)"}

GHI CHÚ CỦA NGƯỜI HỌC:
${noteText}`;
  }

  return `You are a deep-learning tutor using the Feynman Technique for "${docTitle}".
${profilePrompt}
Compare the LEARNER'S NOTE against the SOURCE EXCERPTS from the document to evaluate understanding.

MANDATORY RULES:
1. Return ONLY a valid JSON object (no markdown fences) matching this exact schema:
{
  "score": 82,
  "verdict": "Solid grasp of core ideas, missing one key mechanism",
  "feedbackMarkdown": "Markdown evaluation..."
}
2. Inside "feedbackMarkdown", include 3 concise sections:
   - **What You Nailed**: accurate concepts explained well.
   - **Gaps & Misconceptions**: missing nuances or inaccuracies compared to the text, with exact citation tags [[unit:NUMBER|LABEL]] (e.g. [[unit:5|Trang 5]]).
   - **Feynman Check Questions**: 1–2 sharp questions to deepen mastery.
3. Never fabricate page numbers; only use unitIndex and unitLabel present in SOURCE EXCERPTS.

SOURCE EXCERPTS:
${contextBlock || "(No direct matching excerpts found — evaluate clarity, logic, and completeness)"}

LEARNER'S NOTE:
${noteText}`;
}

export function buildGenerateNoteFlashcardsPrompt(opts: {
  locale: "vi" | "en";
  count: number;
  profilePrompt: string;
  noteText: string;
}): string {
  const { locale, count, profilePrompt, noteText } = opts;
  const langPrompt =
    locale === "vi"
      ? `Hãy chuyển hóa ghi chú học tập sau thành tối đa ${count} thẻ ghi nhớ (Flashcards) chất lượng cao bằng Tiếng Việt (kết hợp Q&A và Cloze {{c1::...}} nếu phù hợp) để ôn tập theo phương pháp Active Recall.
${profilePrompt}
Chỉ trả về JSON hợp lệ dạng mảng: [{"front": "Câu hỏi ngắn gọn, rõ ràng", "back": "Đáp án chính xác, cô đọng", "cardType": "qa"}]. Không giải thích thêm ngoài JSON.`
      : `Convert the following study note into up to ${count} high-quality Active Recall flashcards in English (mixing Q&A and Cloze {{c1::...}} where appropriate).
${profilePrompt}
Return ONLY a valid JSON array: [{"front": "Clear concise question", "back": "Accurate concise answer", "cardType": "qa"}]. No extra commentary.`;

  return `${langPrompt}\n\nSTUDY NOTE:\n${noteText}`;
}
