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

export function buildSelectionAiPrompt(opts: {
  action: "rewrite_selection" | "explain_selection" | "summarize_selection";
  locale: "vi" | "en";
  docTitle: string;
  profilePrompt: string;
  selectedText: string;
  noteContext: string;
}): string {
  const { action, locale, docTitle, profilePrompt, selectedText, noteContext } =
    opts;
  const ctxSection = noteContext.trim()
    ? `\n${locale === "vi" ? "NGỮ CẢNH GHI CHÚ XUNG QUANH" : "SURROUNDING NOTE CONTEXT"}:\n${noteContext.slice(0, 3000)}\n`
    : "";

  if (action === "rewrite_selection") {
    return locale === "vi"
      ? `Bạn là biên tập viên ghi chú học tập cho "${docTitle}".
${profilePrompt}
Hãy viết lại ĐOẠN VĂN ĐƯỢC CHỌN cho mượt mà, súc tích, rõ ràng hơn bằng Markdown. TUYỆT ĐỐI giữ nguyên ý chính, công thức $LaTeX$, code, và thẻ trích dẫn [[...]] nếu có. Chỉ trả về đoạn văn đã viết lại, không thêm lời chào.${ctxSection}
ĐOẠN VĂN ĐƯỢC CHỌN:
${selectedText}`
      : `You are a study note editor for "${docTitle}".
${profilePrompt}
Rewrite the SELECTED PASSAGE to be clearer, smoother, and more concise in Markdown. PRESERVE core meaning, $LaTeX$ math, code, and [[...]] links if present. Return ONLY the rewritten passage with no preamble.${ctxSection}
SELECTED PASSAGE:
${selectedText}`;
  }

  if (action === "explain_selection") {
    return locale === "vi"
      ? `Bạn là gia sư giải thích khái niệm dễ hiểu cho "${docTitle}".
${profilePrompt}
Hãy giải thích ĐOẠN VĂN ĐƯỢC CHỌN thật dễ hiểu bằng ngôn ngữ trực quan, có thể kèm 1 ví dụ ngắn hoặc phép ẩn dụ nếu hữu ích (bằng Markdown, hỗ trợ $LaTeX$). Chỉ trả về phần giải thích gọn gàng.${ctxSection}
ĐOẠN VĂN ĐƯỢC CHỌN:
${selectedText}`
      : `You are a clear, intuitive tutor for "${docTitle}".
${profilePrompt}
Explain the SELECTED PASSAGE in simple, intuitive terms in Markdown ($LaTeX$ supported), adding a brief concrete example or analogy if helpful. Return ONLY the clean explanation.${ctxSection}
SELECTED PASSAGE:
${selectedText}`;
  }

  return locale === "vi"
    ? `Hãy tóm tắt ĐOẠN VĂN ĐƯỢC CHỌN sau thành 1–3 ý cô đọng nhất bằng Markdown (giữ công thức $LaTeX$ hoặc [[...]] nếu quan trọng). Chỉ trả về phần tóm tắt.${ctxSection}
ĐOẠN VĂN ĐƯỢC CHỌN:
${selectedText}`
    : `Summarize the SELECTED PASSAGE below into 1–3 crisp Markdown bullet points or sentences (preserving key $LaTeX$ or [[...]] links). Return ONLY the summary.${ctxSection}
SELECTED PASSAGE:
${selectedText}`;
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

export function buildExpandMermaidNodePrompt(opts: {
  locale: "vi" | "en";
  docTitle: string;
  nodeLabel: string;
  mermaidCode: string;
  contextBlock: string;
  profilePrompt: string;
}): string {
  const { locale, docTitle, nodeLabel, mermaidCode, contextBlock, profilePrompt } =
    opts;
  if (locale === "vi") {
    return `Bạn là chuyên gia thiết kế sơ đồ tư duy Mermaid cho tài liệu/ghi chú "${docTitle}".
${profilePrompt}
Nhiệm vụ: Giữ nguyên toàn bộ cấu trúc và các node hiện có của sơ đồ Mermaid dưới đây, CHỈ mở rộng thêm 2–4 nhánh con cô đọng, giàu giá trị học tập trực tiếp dưới node có nhãn "${nodeLabel}".

QUY TẮC BẮT BUỘC:
1. Chỉ trả về MÃ MERMAID hợp lệ (bắt đầu bằng \`flowchart TD\` hoặc \`flowchart LR\` giống sơ đồ gốc), KHÔNG bọc \`\`\`mermaid, KHÔNG giải thích thêm.
2. Mọi nhãn node phải đặt trong ngoặc vuông + ngoặc kép: \`ID["Nhãn ngắn gọn"]\`. Không dùng dấu ngoặc kép \`"\` hay dấu ngoặc vuông bên trong nhãn.
3. Mỗi nhãn ngắn gọn tối đa ~8 từ, bám sát ngữ cảnh tài liệu/ghi chú nếu có.

NGỮ CẢNH THAM KHẢO:
${contextBlock || "(Dựa trên kiến thức cốt lõi của chủ đề trong sơ đồ)"}

SƠ ĐỒ MERMAID HIỆN TẠI:
${mermaidCode}`;
  }

  return `You are a Mermaid study mindmap architect for "${docTitle}".
${profilePrompt}
Task: Preserve the entire existing Mermaid diagram structure and nodes, and ONLY expand the node labeled "${nodeLabel}" by adding 2–4 crisp, high-yield child branches directly beneath it.

MANDATORY RULES:
1. Return ONLY valid Mermaid code (keeping the same \`flowchart TD\` or \`flowchart LR\` header), NO \`\`\`mermaid fences, NO commentary.
2. Wrap every node label in square brackets + double quotes: \`ID["Concise label"]\`. Never put raw double quotes or square brackets inside a label.
3. Keep each label concise (~8 words max) and grounded in the reference context when available.

REFERENCE CONTEXT:
${contextBlock || "(Ground in core domain concepts matching the diagram)"}

CURRENT MERMAID DIAGRAM:
${mermaidCode}`;
}

export function buildSimplifyMermaidPrompt(opts: {
  locale: "vi" | "en";
  docTitle: string;
  mermaidCode: string;
  profilePrompt: string;
}): string {
  const { locale, docTitle, mermaidCode, profilePrompt } = opts;
  if (locale === "vi") {
    return `Bạn là chuyên gia tinh gọn sơ đồ tư duy Mermaid cho "${docTitle}".
${profilePrompt}
Nhiệm vụ: Tái cấu trúc và rút gọn sơ đồ Mermaid dưới đây cho mạch lạc, dễ nhớ hơn (gom nhánh trùng lặp, giữ các ý cốt lõi nhất, nhãn ngắn gọn súc tích ≤ 7 từ, giữ thẻ số trang/mục nếu có).

QUY TẮC BẮT BUỘC:
1. Chỉ trả về MÃ MERMAID hợp lệ (\`flowchart TD\` hoặc \`flowchart LR\` giống bản gốc), KHÔNG bọc \`\`\`mermaid, KHÔNG giải thích thêm.
2. Dùng cú pháp chuẩn \`ID["Nhãn"]\` và \`A --> B\`, không chứa dấu \`"\` hay ngoặc vuông bên trong nhãn.

SƠ ĐỒ MERMAID GỐC:
${mermaidCode}`;
  }

  return `You are a Mermaid study diagram editor for "${docTitle}".
${profilePrompt}
Task: Restructure and simplify the Mermaid diagram below so it is cleaner and easier to memorize (merge redundant branches, keep the highest-yield concepts, crisp labels ≤ 7 words, preserve any page/unit citations).

MANDATORY RULES:
1. Return ONLY valid Mermaid code (preserving \`flowchart TD\` or \`flowchart LR\`), NO \`\`\`mermaid fences, NO commentary.
2. Use standard \`ID["Label"]\` and \`A --> B\` syntax with no raw quotes or brackets inside labels.

ORIGINAL MERMAID DIAGRAM:
${mermaidCode}`;
}

export function buildSynthesizeHighlightsPrompt(opts: {
  locale: "vi" | "en";
  docTitle: string;
  scopeLabel: string;
  profilePrompt: string;
  tocOutline: string;
  highlightsBlock: string;
}): string {
  const { locale, docTitle, scopeLabel, profilePrompt, tocOutline, highlightsBlock } =
    opts;
  const tocSection = tocOutline
    ? `\nDOCUMENT STRUCTURE (TOC):\n${tocOutline}\n`
    : "";

  if (locale === "vi") {
    return `Bạn là trợ lý tổng hợp tri thức học sâu cho tài liệu "${docTitle}" (${scopeLabel}).
${profilePrompt}
Hãy gom nhóm và tổng hợp các đoạn Highlight + ghi chú bên lề dưới đây thành một bản ghi chú học tập mạch lạc, sạch sẽ bằng Markdown (hỗ trợ $LaTeX$):

YÊU CẦU BẮT BUỘC:
1. Gom nhóm theo chủ đề / cấu trúc mục lục (TOC), KHỬ TRÙNG LẶP các ý lặp lại giữa các đoạn highlight.
2. Diễn đạt lại mạch lạc nhưng trung thành với nội dung gốc, chèn chính xác thẻ trích dẫn nguồn dạng [[unit:SỐ|NHÃN]] cho mỗi ý quan trọng (chỉ dùng số unit có trong dữ liệu).
3. Giữ lại các góc nhìn / bình luận riêng của người học nếu có trong phần ghi chú bên lề của highlight.
4. Kết thúc bằng mục **"## Câu hỏi mở & Điểm cần làm rõ"** (2–3 câu hỏi gợi mở giúp người học kết nối hoặc đào sâu thêm).
5. Chỉ trả về nội dung Markdown sạch, không thêm lời chào.
${tocSection}
DANH SÁCH HIGHLIGHTS:
${highlightsBlock}`;
  }

  return `You are a deep-reading knowledge synthesizer for "${docTitle}" (${scopeLabel}).
${profilePrompt}
Cluster and synthesize the highlights and margin notes below into a coherent, high-yield study note in clean Markdown ($LaTeX$ supported):

MANDATORY RULES:
1. Group ideas by topic / document TOC hierarchy and DEDUPLICATE overlapping highlights.
2. Synthesize crisply while remaining faithful to the source, citing exact [[unit:NUMBER|LABEL]] tags for each key point (only use unit numbers present in the highlights).
3. Preserve the learner's own margin notes and reflections.
4. End with a **"## Open Questions & Points to Clarify"** section (2–3 sharp questions for deeper study).
5. Return ONLY clean Markdown with no preamble.
${tocSection}
HIGHLIGHTS:
${highlightsBlock}`;
}

export function buildCrossDocSynthesizePrompt(opts: {
  locale: "vi" | "en";
  focusTopic: string;
  profilePrompt: string;
  sourcesBlock: string;
}): string {
  const { locale, focusTopic, profilePrompt, sourcesBlock } = opts;
  const focusLine = focusTopic.trim()
    ? locale === "vi"
      ? `\nTRỌNG TÂM SO SÁNH NGƯỜI HỌC YÊU CẦU: "${focusTopic.trim()}"`
      : `\nLEARNER'S FOCUS TOPIC: "${focusTopic.trim()}"`
    : "";

  if (locale === "vi") {
    return `Bạn là chuyên gia tổng hợp tri thức liên tài liệu. Hãy phân tích, đối chiếu và tổng hợp các ghi chú/tài liệu dưới đây bằng Tiếng Việt (Markdown chuẩn, hỗ trợ $LaTeX$).
${profilePrompt}${focusLine}

CẤU TRÚC BẮT BUỘC:
1. **Tổng quan kết nối**: 1 đoạn ngắn nêu sợi dây liên kết cốt lõi giữa các nguồn.
2. **Điểm đồng nhất & Bổ trợ**: những nguyên lý/khái niệm thống nhất hoặc bổ sung nhau (ghi rõ nguồn dạng **[Tên tài liệu · Mục]**).
3. **Điểm khác biệt / Mâu thuẫn / Khác góc nhìn**: chỉ rõ chỗ các nguồn tiếp cận khác nhau, điều kiện áp dụng khác nhau, hoặc tranh luận.
4. **Bảng so sánh tổng hợp**: tạo bảng Markdown rõ ràng theo các tiêu chí quan trọng nhất giữa các tài liệu.
5. **Câu hỏi tổng hợp bậc cao**: 2 câu hỏi giúp người học liên kết kiến thức đa nguồn.

Chỉ trả về Markdown sạch, không bịa đặt thông tin ngoài nguồn cung cấp.

CÁC NGUỒN TRI THỨC:
${sourcesBlock}`;
  }

  return `You are a cross-document knowledge synthesizer. Analyze, compare, and synthesize the notes and documents below in crisp Markdown ($LaTeX$ supported).
${profilePrompt}${focusLine}

MANDATORY STRUCTURE:
1. **Core Synthesis**: concise overview of how these sources connect.
2. **Agreements & Complements**: shared principles or complementary insights (cite **[Document Title · Unit]**).
3. **Contrasts, Tensions & Nuances**: where sources differ in assumptions, methods, or conclusions.
4. **Comparison Matrix**: a clean Markdown table comparing the sources across key dimensions.
5. **Cross-Source Synthesis Questions**: 2 higher-order questions linking the materials.

Return ONLY clean Markdown grounded strictly in the provided sources.

SOURCES:
${sourcesBlock}`;
}

export function buildCrossDocFlashcardsPrompt(opts: {
  locale: "vi" | "en";
  count: number;
  focusTopic: string;
  profilePrompt: string;
  docCatalog: string;
  sourcesBlock: string;
}): string {
  const { locale, count, focusTopic, profilePrompt, docCatalog, sourcesBlock } =
    opts;
  const focusLine = focusTopic.trim()
    ? `\nFOCUS TOPIC: "${focusTopic.trim()}"`
    : "";

  if (locale === "vi") {
    return `Bạn là chuyên gia thiết kế bộ thẻ ôn tập xen kẽ (Interleaved Practice Flashcards) kết nối nhiều tài liệu bằng Tiếng Việt.
${profilePrompt}${focusLine}

Tạo đúng tối đa ${count} thẻ Flashcard chất lượng cao (kết hợp Q&A và Cloze {{c1::...}}):
- Ưu tiên câu hỏi **so sánh, phân biệt, chuyển giao, hoặc kết nối** khái niệm giữa các tài liệu/ghi chú được chọn (tránh hỏi học vẹt tách rời).
- Mỗi thẻ gắn đúng \`documentId\` chính phù hợp nhất từ DANH SÁCH TÀI LIỆU bên dưới và \`unitIndex\` tương ứng.
- Chỉ trả về JSON hợp lệ dạng mảng:
[{"front":"Câu hỏi ngắn gọn, sắc bén","back":"Đáp án súc tích có nhắc tên nguồn liên quan","cardType":"qa","documentId":"doc_...","unitIndex":1,"unitLabel":"Trang 1"}]

DANH SÁCH TÀI LIỆU HỢP LỆ:
${docCatalog}

CÁC NGUỒN TRI THỨC:
${sourcesBlock}`;
  }

  return `You are an expert in Interleaved Practice Flashcard design across multiple documents in English.
${profilePrompt}${focusLine}

Create up to ${count} high-yield Active Recall flashcards (mixing Q&A and Cloze {{c1::...}}):
- Prioritize questions that **compare, contrast, discriminate, or bridge** concepts across the selected notes/documents rather than isolated rote facts.
- Assign each card the best matching \`documentId\` from the VALID DOCUMENTS list below plus its \`unitIndex\` and \`unitLabel\`.
- Return ONLY a valid JSON array:
[{"front":"Sharp concise question","back":"Concise answer referencing relevant source(s)","cardType":"qa","documentId":"doc_...","unitIndex":1,"unitLabel":"Page 1"}]

VALID DOCUMENTS:
${docCatalog}

SOURCES:
${sourcesBlock}`;
}

export function buildCanvasSynthesizePrompt(opts: {
  locale: "vi" | "en";
  canvasTitle: string;
  focusPrompt: string;
  profilePrompt: string;
  cardsBlock: string;
}): string {
  const { locale, canvasTitle, focusPrompt, profilePrompt, cardsBlock } = opts;
  const focusLine = focusPrompt.trim()
    ? locale === "vi"
      ? `\nGỢI Ý TRỌNG TÂM: "${focusPrompt.trim()}"`
      : `\nFOCUS DIRECTION: "${focusPrompt.trim()}"`
    : "";

  if (locale === "vi") {
    return `Bạn là trợ lý tư duy trực quan trên Canvas "${canvasTitle}".
${profilePrompt}${focusLine}
Nhiệm vụ: Tổng hợp các thẻ kiến thức dưới đây thành MỘT thẻ tổng hợp sắc bén, nối kết ý chính, chỉ ra mối quan hệ cốt lõi hoặc điểm bổ sung/mâu thuẫn giữa chúng.

QUY TẮC:
- Trả về JSON hợp lệ theo đúng mẫu:
{"title":"Tiêu đề ngắn gọn (≤ 10 từ)","markdown":"Nội dung Markdown súc tích (dùng bullet ngắn, in đậm ý chính, hỗ trợ $LaTeX$)","edgeLabel":"nhãn nối ngắn (2-3 từ)"}
- Chỉ dựa vào nội dung các thẻ được cung cấp, viết gọn dễ đọc trên một thẻ Canvas (~120–240 từ).

CÁC THẺ NGUỒN:
${cardsBlock}`;
  }

  return `You are a visual-thinking synthesizer working on Canvas "${canvasTitle}".
${profilePrompt}${focusLine}
Task: Synthesize the selected cards below into ONE crisp synthesis card that connects the core ideas and highlights patterns, complements, or tensions.

RULES:
- Return ONLY valid JSON matching:
{"title":"Short crisp title (≤ 10 words)","markdown":"Concise Markdown (short bullets, bold key concepts, $LaTeX$ supported)","edgeLabel":"short edge label (2-3 words)"}
- Stay grounded in the provided cards and keep it scannable on a Canvas card (~120–240 words).

SOURCE CARDS:
${cardsBlock}`;
}

export function buildCanvasExpandPrompt(opts: {
  locale: "vi" | "en";
  canvasTitle: string;
  count: number;
  focusPrompt: string;
  profilePrompt: string;
  cardsBlock: string;
}): string {
  const { locale, canvasTitle, count, focusPrompt, profilePrompt, cardsBlock } =
    opts;
  const focusLine = focusPrompt.trim()
    ? locale === "vi"
      ? `\nHƯỚNG MỞ RỘNG: "${focusPrompt.trim()}"`
      : `\nEXPANSION FOCUS: "${focusPrompt.trim()}"`
    : "";

  if (locale === "vi") {
    return `Bạn là chuyên gia phát triển ý tưởng trên bảng tư duy Canvas "${canvasTitle}".
${profilePrompt}${focusLine}
Nhiệm vụ: Từ thẻ/nhóm thẻ nguồn dưới đây, hãy mở rộng thành đúng ${Math.min(4, Math.max(2, count))} thẻ con riêng biệt (ví dụ: cơ chế/nguyên lý, ví dụ ứng dụng, điểm phản biện/giới hạn, câu hỏi mở rộng).

QUY TẮC:
- Chỉ trả về JSON hợp lệ dạng:
{"branches":[{"title":"Tiêu đề thẻ con","markdown":"### Tiêu đề thẻ con\\n- Ý ngắn gọn 1\\n- Ý ngắn gọn 2","edgeLabel":"quan hệ ngắn","color":"4"}]}
- \`color\` là một trong "1".."6". Mỗi thẻ con viết súc tích (40–90 từ) để đọc trực quan ngay trên Canvas.

THẺ NGUỒN:
${cardsBlock}`;
  }

  return `You are a visual-thinking brainstorm partner on Canvas "${canvasTitle}".
${profilePrompt}${focusLine}
Task: Expand the source card(s) below into ${Math.min(4, Math.max(2, count))} distinct child cards (e.g., mechanism/principle, concrete example, edge case/critique, follow-up question).

RULES:
- Return ONLY valid JSON matching:
{"branches":[{"title":"Child card title","markdown":"### Child card title\\n- Concise point 1\\n- Concise point 2","edgeLabel":"short relation","color":"4"}]}
- \`color\` must be one of "1".."6". Keep each child card crisp (40–90 words) so it reads cleanly on a Canvas card.

SOURCE CARDS:
${cardsBlock}`;
}

export function buildCanvasFlashcardsPrompt(opts: {
  locale: "vi" | "en";
  canvasTitle: string;
  count: number;
  focusPrompt: string;
  profilePrompt: string;
  cardsBlock: string;
}): string {
  const { locale, canvasTitle, count, focusPrompt, profilePrompt, cardsBlock } =
    opts;
  const focusLine = focusPrompt.trim()
    ? locale === "vi"
      ? `\nTRỌNG TÂM ÔN TẬP: "${focusPrompt.trim()}"`
      : `\nSTUDY FOCUS: "${focusPrompt.trim()}"`
    : "";

  if (locale === "vi") {
    return `Bạn là chuyên gia thiết kế Flashcard Active Recall (FSRS) từ bản đồ tư duy Canvas "${canvasTitle}".
${profilePrompt}${focusLine}
Tạo tối đa ${count} thẻ Flashcard chất lượng cao (kết hợp Q&A và Cloze {{c1::...}}) từ các thẻ Canvas dưới đây.
- Ưu tiên hỏi về mối liên kết nhân quả, so sánh, áp dụng và định nghĩa cốt lõi.
- Chỉ trả về JSON mảng hợp lệ:
[{"front":"Câu hỏi ngắn gọn","back":"Đáp án rõ ràng","cardType":"qa"}]

NỘI DUNG CÁC THẺ CANVAS:
${cardsBlock}`;
  }

  return `You are an expert Active Recall (FSRS) flashcard designer converting Canvas "${canvasTitle}" cards into review items.
${profilePrompt}${focusLine}
Generate up to ${count} high-yield flashcards (mixing Q&A and Cloze {{c1::...}}) from the selected Canvas cards below.
- Focus on causal links, distinctions, applications, and core principles.
- Return ONLY a valid JSON array:
[{"front":"Concise sharp question","back":"Clear concise answer","cardType":"qa"}]

SELECTED CANVAS CARDS:
${cardsBlock}`;
}

export function buildCanvasDiagramPrompt(opts: {
  locale: "vi" | "en";
  canvasTitle: string;
  diagramType: "flowchart" | "architecture" | "uml" | "erd" | "mindmap" | "swimlane";
  focusPrompt: string;
  profilePrompt: string;
  cardsBlock: string;
}): string {
  const { locale, canvasTitle, diagramType, focusPrompt, profilePrompt, cardsBlock } = opts;
  const shapeHint: Record<typeof diagramType, string> = {
    flowchart: "terminator (start/end), rounded (process), diamond (decision), parallelogram (I/O), cylinder (DB)",
    architecture: "browser, mobile, client, api_gateway, server, microservice, cache, queue, cylinder, cloud, firewall, load_balancer",
    uml: "uml_class (with tableRows), uml_interface (with tableRows), uml_actor, uml_usecase, uml_component",
    erd: "erd_table (with tableRows like 'PK id: uuid', 'FK user_id: uuid', 'name: text') and edges with fromArrow/toArrow (erd_only_one, erd_zero_many, erd_one_many)",
    mindmap: "ellipse (center topic), rounded (branches & sub-branches)",
    swimlane: "rounded (process steps), diamond (decisions), terminator (start/end)",
  };

  const contextSection = cardsBlock.trim()
    ? `\nSOURCE NOTES / CARDS:\n${cardsBlock}\n`
    : "";

  if (locale === "vi") {
    return `Bạn là kiến trúc sư sơ đồ chuyên nghiệp (tương đương draw.io) trên Canvas "${canvasTitle}".
${profilePrompt}
Nhiệm vụ: Tạo một sơ đồ loại "${diagramType}" rõ ràng, đẹp mắt (4–12 node, có mũi tên liên kết hợp lý) dựa trên yêu cầu và ngữ cảnh dưới đây.
YÊU CẦU: ${focusPrompt || "Tạo sơ đồ tổng quan rõ ràng từ các thẻ nguồn"}
${contextSection}
HÌNH DẠNG NÊN DÙNG: ${shapeHint[diagramType]}
QUY TẮC BẮT BUỘC:
- Chỉ trả về JSON hợp lệ dạng:
{"direction":"TB","nodes":[{"key":"n1","label":"Nhãn ngắn gọn","shape":"rounded","fill":"#dbeafe","stroke":"#2563eb","tableRows":[]}],"edges":[{"from":"n1","to":"n2","label":"nhãn cạnh","dashed":false}]}
- Dùng mã màu hex pastel rõ ràng cho fill (#dbeafe, #dcfce7, #fef3c7, #f3e8ff, #fee2e2, #e0f2fe) và màu viền đậm tương ứng (#2563eb, #16a34a, #d97706, #7c3aed, #dc2626, #0284c7).
- Với UML/ERD, điền mảng \`tableRows\` (3–6 dòng ngắn gọn).`;
  }

  return `You are a professional diagram architect (draw.io grade) for Canvas "${canvasTitle}".
${profilePrompt}
Task: Generate a clean, structured "${diagramType}" diagram (4–12 nodes with meaningful directed edges) from the request and context below.
REQUEST: ${focusPrompt || "Create a clear visual diagram from the source cards"}
${contextSection}
PREFERRED SHAPES: ${shapeHint[diagramType]}
MANDATORY RULES:
- Return ONLY valid JSON matching:
{"direction":"TB","nodes":[{"key":"n1","label":"Concise Label","shape":"rounded","fill":"#dbeafe","stroke":"#2563eb","tableRows":[]}],"edges":[{"from":"n1","to":"n2","label":"edge label","dashed":false}]}
- Use clean pastel hex fills (#dbeafe, #dcfce7, #fef3c7, #f3e8ff, #fee2e2, #e0f2fe) paired with matching crisp border strokes (#2563eb, #16a34a, #d97706, #7c3aed, #dc2626, #0284c7).
- For UML/ERD, populate \`tableRows\` (3–6 concise attributes/methods/columns).`;
}
