export function buildStudioFormatHint(locale: "vi" | "en") {
  const rule = locale === "vi"
    ? 'Khi tạo Artifact có thể chỉnh sửa, dùng khối mã với title="..." id="..." và giữ nguyên id, định dạng khi sửa. Chọn ngôn ngữ khối mã theo mẫu dưới đây. Giữ định dạng HTML trong <article> của docx đã sửa, styles/widths của xlsx và scene/layers của pptx, bảng trắng. Khi sửa slide có scene, cập nhật cả text của lớp tương ứng. Dùng docx cho Markdown, pptx cho các slide Markdown cách nhau bằng --- hoặc JSON slides, latex cho công thức KaTeX.'
    : 'For editable artifacts use fenced blocks with title="..." id="..." and preserve the id and format on edits. Choose a fence language from the examples below. Preserve edited docx HTML in <article>, xlsx styles/widths, pptx scenes and whiteboard layers. When editing a slide with a scene, update the corresponding layer text too. Use docx for Markdown, pptx for Markdown slides separated by --- or slides JSON, latex for KaTeX math.';
  return [
    rule,
    'xlsx {"sheets":[{"name":"Sheet1","rows":[["A","B"],[1,2]]}]}',
    'pptx {"theme":"corporate","slides":[{"title":"A","layout":"content","bullets":["B"],"notes":"C"}]} (title | content | two_column)',
    locale==="vi"
      ? "Ưu tiên khối chart cho biểu đồ dữ liệu chỉnh sửa được. Chọn bar/horizontal để so sánh, line/area cho thời gian, stacked cho thành phần cộng được, heatmap cho ma trận, radar cho 3–12 tiêu chí không âm cùng thang đo, pie/donut chỉ cho một chuỗi tỷ trọng không âm, tổng dương, tối đa 12 mục. Không bịa số liệu, đơn vị, nguồn hoặc mục tiêu. Giữ đúng thứ tự và độ dài của mọi chuỗi (tối đa 8 chuỗi × 100 nhãn). Dùng subtitle để nêu nhận xét kiểm chứng được."
      : "Prefer chart fences for editable data plots. Use bar/horizontal for comparisons, line/area for time, stacked for additive components, heatmap for matrices, radar for 3–12 nonnegative criteria on a common scale, pie/donut only for one nonnegative part-to-whole series with positive sum and ≤12 labels. Never invent data, units, sources or targets. Align every series to the labels in order and length (up to 8 series × 100 labels). Use subtitle for a verifiable observation.",
    'chart {"type":"line","labels":["Q1","Q2"],"unit":"kg","name":"A","color":"#5162d4","values":[10,20],"series":[{"name":"B","values":[12,18],"color":"#0d9488"}],"target":16,"legend":true,"showValues":false,"grid":true,"source":"…"}',
    locale==="vi"
      ? "Ưu tiên khối design chứa JSON cho poster, bìa, banner, infographic chỉnh sửa từng lớp. Xếp lớp từ nền lên trên, tọa độ x,y ở góc trái trên, w,h dương. Chừa lề 6%, căn theo lưới, tạo phân cấp chữ, đủ tương phản và chỗ xuống dòng. Kiểm tra lớp không bị cắt hoặc che chữ. Giữ lớp locked và nội dung ngoài yêu cầu khi sửa. SVG tùy biến dùng khối svg."
      : "Prefer a design JSON fence for editable posters, covers, banners and infographics. Order layers back to front, x,y at top left, positive w,h. Use 6% margins, a grid, clear type hierarchy, contrast and space for wrapping. Check for clipping and occluded text. Preserve locked layers and unrelated content on edits. Use svg for custom vector markup.",
    'design {"width":960,"height":540,"background":"#112039","layers":[{"type":"ellipse","x":600,"y":120,"w":300,"h":300,"fill":"#fcb762"},{"type":"text","x":60,"y":156,"w":500,"h":228,"text":"Title","size":64,"bold":true,"color":"#ffffff"}]}',
    "design: 100–4096 px, ≤250 layers. type=text|rect|ellipse|diamond|triangle|star|line|arrow. fill/stroke=#RRGGBB|none, color=#RRGGBB, weight=0–50, radius=0–256, opacity=0–1, rotation=−360…360, size=6–240, font=Arial|Georgia|Verdana|Courier New, align=left|center|right.",
    'whiteboard {"cards":[{"text":"A","x":20,"y":20,"color":"yellow"}]} (yellow | pink | blue | green, 176×144 px)',
    'flashcards {"cards":[{"front":"Q","back":"A"}]}',
  ].join("\n");
}
