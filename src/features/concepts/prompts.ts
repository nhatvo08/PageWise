export function buildConceptExtractionPrompts(opts: {
  locale: "vi" | "en";
  docTitle: string;
  unitIndex: number;
  unitLabel: string;
  unitContent: string;
}): { system: string; prompt: string } {
  const { locale, docTitle, unitIndex, unitLabel, unitContent } = opts;

  if (locale === "vi") {
    return {
      system: `Bạn là chuyên gia khoa học học tập trích xuất khái niệm cốt lõi (Concept Graph) từ tài liệu.
QUY TẮC BẮT BUỘC:
- Trích xuất 3–7 khái niệm học thuật cốt lõi, có thể kiểm tra truy xuất được (KHÔNG trích mục lục chung chung như "Giới thiệu", "Kết luận").
- Mỗi khái niệm phải có shortDefinition súc tích (1–2 câu) và sourceQuote là một câu nguyên văn ngắn trích từ văn bản nguồn.
- Chỉ tạo cạnh (edges) loại: "prerequisite" (cần hiểu nguồn trước khi hiểu đích), "confusable" (hai khái niệm dễ nhầm lẫn với nhau), "part_of", hoặc "transfers_to".
- Chỉ trả về JSON hợp lệ theo schema yêu cầu.`,
      prompt: `Tài liệu: "${docTitle}"
Mục: #${unitIndex} (${unitLabel})

NỘI DUNG MỤC:
${unitContent.slice(0, 9000)}

Hãy trích xuất danh sách khái niệm cốt lõi và các mối quan hệ giữa chúng dưới dạng JSON.`,
    };
  }

  return {
    system: `You are a learning-science specialist extracting an atomic Concept Graph from study material.
MANDATORY RULES:
- Extract 3–7 core testable concepts (NEVER extract generic structural headings like "Introduction" or "Conclusion").
- Every concept must include a crisp shortDefinition (1–2 sentences) and a short verbatim sourceQuote from the passage.
- Create edges only for: "prerequisite", "confusable" (easily confused pair), "part_of", or "transfers_to".
- Return strictly valid JSON matching the requested schema.`,
    prompt: `Document: "${docTitle}"
Section: #${unitIndex} (${unitLabel})

SECTION CONTENT:
${unitContent.slice(0, 9000)}

Extract the core concepts and their relationships as JSON.`,
  };
}
