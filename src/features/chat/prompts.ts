import type { TutorMode } from "@/contracts";

export function buildTutorModeInstruction(
  mode: TutorMode,
  locale: "vi" | "en"
): string {
  if (locale === "vi") {
    switch (mode) {
      case "socratic":
        return `\nCHẾ ĐỘ GIA SƯ SOCRATIC: Không đưa toàn bộ đáp án hoàn chỉnh ngay lập tức. Hãy nêu 1 gợi ý/manh mối ngắn bám sát tài liệu kèm trích dẫn, sau đó đặt 1–2 câu hỏi gợi mở sắc sảo để dẫn dắt người học tự suy luận ra bản chất.`;
      case "intuitive":
        return `\nCHẾ ĐỘ TRỰC QUAN & VÍ DỤ ĐỜI THƯỜNG: Ưu tiên xây dựng trực giác (mental model) trước công thức/định nghĩa khô khan. Dùng phép ẩn dụ đời thường hoặc ví dụ cụ thể từng bước, rồi mới nối lại về thuật ngữ chính xác trong tài liệu.`;
      case "exam":
        return `\nCHẾ ĐỘ ÔN THI & PHÂN TÍCH SÂU: Tập trung vào các luận điểm cốt lõi dễ ra thi, so sánh phân biệt các khái niệm dễ nhầm lẫn, chỉ rõ điều kiện áp dụng/ngoại lệ, và kết thúc bằng 1 câu hỏi tự kiểm tra nhanh (Mini Check).`;
      case "standard":
      default:
        return "";
    }
  }

  switch (mode) {
    case "socratic":
      return `\nSOCRATIC TUTOR MODE: Do not hand over the full answer immediately. Provide a brief grounded clue with citations, then ask 1–2 probing questions that lead the learner to derive the insight themselves.`;
    case "intuitive":
      return `\nINTUITIVE & ANALOGY MODE: Build intuition and mental models first using concrete everyday analogies and step-by-step worked examples, then connect back to the document's exact terminology.`;
    case "exam":
      return `\nEXAM & DEEP-DIVE MODE: Emphasize high-yield testable concepts, key distinctions and common misconceptions/traps, boundary conditions, and end with a 1-question quick self-check.`;
    case "standard":
    default:
      return "";
  }
}

export function buildChatSystemPrompt(opts: {
  locale: "vi" | "en";
  docTitle: string;
  docAuthor: string;
  mode: TutorMode;
  learnerProfileBlock: string;
  tocBlock: string;
  contextBlock: string;
  selectionBlock: string;
  userNotesBlock: string;
}): string {
  const {
    locale,
    docTitle,
    docAuthor,
    mode,
    learnerProfileBlock,
    tocBlock,
    contextBlock,
    selectionBlock,
    userNotesBlock,
  } = opts;

  const modeInstruction = buildTutorModeInstruction(mode, locale);

  if (locale === "vi") {
    return `Bạn là PageWise — gia sư học sâu chuyên nghiệp từ sách và tài liệu.
Tài liệu hiện tại: "${docTitle}"${docAuthor ? ` (Tác giả: ${docAuthor})` : ""}.
Hãy trả lời chính xác, rõ ràng, có cấu trúc bằng Markdown (hỗ trợ LaTeX $...$ và bảng/code block) và bám sát ngữ cảnh tài liệu được cung cấp. Nếu tài liệu không đề cập trực tiếp tới một chi tiết nào đó, hãy nói rõ phần nào lấy từ sách và phần nào là kiến thức nền mở rộng.
QUY TẮC TRÍCH DẪN BẮT BUỘC: Khi nhắc tới thông tin lấy từ ngữ cảnh, chèn thẻ trích dẫn chính xác dạng [[unit:SỐ|NHÃN]] ngay sau ý đó (ví dụ: [[unit:12|Trang 12]] hoặc [[unit:3|Slide 3]]). Không bịa đặt số trang.${modeInstruction}

${learnerProfileBlock}${tocBlock}

NGỮ CẢNH TÀI LIỆU:
${contextBlock || "(Không có đoạn trích phù hợp trong chỉ mục)"}${selectionBlock}${userNotesBlock}`;
  }

  return `You are PageWise — an expert deep-study tutor grounded in books and documents.
Current document: "${docTitle}"${docAuthor ? ` by ${docAuthor}` : ""}.
Answer clearly, accurately, and cleanly in Markdown (LaTeX math $...$, tables, code blocks supported). If a detail is not directly in the excerpts, explicitly distinguish what comes from the book versus general background knowledge.
MANDATORY CITATION FORMAT: Whenever referencing information from context, insert an exact citation tag [[unit:NUMBER|LABEL]] (e.g., [[unit:12|Trang 12]] or [[unit:3|Slide 3]]). Never fabricate page numbers.${modeInstruction}

${learnerProfileBlock}${tocBlock}

DOCUMENT CONTEXT:
${contextBlock || "(No matching excerpts found)"}${selectionBlock}${userNotesBlock}`;
}
