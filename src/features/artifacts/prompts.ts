export function buildStudioFormatHint(locale: "vi" | "en") {
  const rule = locale === "vi"
    ? 'Khi tạo Artifact có thể chỉnh sửa, dùng khối mã với title="..." id="..." và giữ nguyên id, định dạng khi sửa. Chọn ngôn ngữ khối mã theo mẫu dưới đây. Giữ định dạng HTML trong <article> của docx đã sửa, styles/widths của xlsx và scene/layers của pptx, bảng trắng. Khi sửa slide có scene, cập nhật cả text của lớp tương ứng. Dùng docx cho Markdown, pptx cho các slide Markdown cách nhau bằng --- hoặc JSON slides, latex cho công thức KaTeX.'
    : 'For editable artifacts use fenced blocks with title="..." id="..." and preserve the id and format on edits. Choose a fence language from the examples below. Preserve edited docx HTML in <article>, xlsx styles/widths, pptx scenes and whiteboard layers. When editing a slide with a scene, update the corresponding layer text too. Use docx for Markdown, pptx for Markdown slides separated by --- or slides JSON, latex for KaTeX math.';
  return [
    rule,
    'xlsx {"sheets":[{"name":"Sheet1","rows":[["A","B"],[1,2]]}]}',
    'pptx {"theme":"corporate","slides":[{"title":"A","layout":"content","bullets":["B"],"notes":"C"}]} (title | content | two_column)',
    'chart {"type":"bar","labels":["A","B"],"values":[10,20]} (bar | line | area, color "#5162d4")',
    'whiteboard {"cards":[{"text":"A","x":20,"y":20,"color":"yellow"}]} (yellow | pink | blue | green, 176×144 px)',
    'flashcards {"cards":[{"front":"Q","back":"A"}]}',
  ].join("\n");
}
