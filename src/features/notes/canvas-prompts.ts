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
