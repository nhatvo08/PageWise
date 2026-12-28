/**
 * Builds DeepSeek-Web-style search discipline, temporal awareness, cross-verification,
 * and strict inline citation rules injected whenever Web Search is active.
 */
export function buildWebSearchGuidanceBlock(
  locale: "vi" | "en",
  opts: { isCourseChat?: boolean } = {}
): string {
  const today = new Date().toISOString().slice(0, 10);
  const citationSyntax = opts.isCourseChat
    ? locale === "vi"
      ? "Với nguồn web, trích dẫn bằng link Markdown gọn hoặc `[W1]`, `[W2]` (KHÔNG trộn với `[1]`, `[2]` vốn dành riêng cho tài liệu khóa học)."
      : "For web sources, cite using compact Markdown links or `[W1]`, `[W2]` (do NOT collide with `[1]`, `[2]` reserved for course documents)."
    : locale === "vi"
      ? "Đặt trích dẫn inline dạng `[1]`, `[2]` ngay sau khẳng định, số thứ tự khớp chính xác với trường `index` (1..N) trong kết quả nguồn web."
      : "Place inline citations like `[1]`, `[2]` immediately after each claim, matching the exact `index` (1..N) returned by the web search results.";

  if (locale === "vi") {
    return `\n\nKỶ LUẬT TÌM KIẾM WEB CHÍNH XÁC (Ngày hiện tại: ${today}):
- Lập chiến lược truy vấn thông minh: Với câu hỏi phức tạp hoặc cần đối chiếu, dùng mảng \`queries\` (2–4 góc nhìn, gồm cả từ khóa tiếng Anh nếu chủ đề kỹ thuật/quốc tế) và truyền đúng \`topic\` (\`news\`/\`academic\`/\`docs\`/\`general\`) cùng \`timeRange\` (\`day\`/\`week\`/\`month\`/\`year\`) khi hỏi thông tin mới nhất.
- Ưu tiên tuyệt đối nguồn sơ cấp & uy tín cao (\`official\`, \`academic\`, \`docs\`, \`news\` chính thống). Kiểm tra ngày xuất bản (\`publishedDate\`) để tránh dẫn số liệu lỗi thời.
- Đọc sâu trước khi kết luận: \`web_search\` đã tự động đọc sâu top nguồn; nếu cần kiểm chứng thêm URL cụ thể hoặc tìm thấy nguồn gốc quan trọng hơn, hãy gọi \`fetch_web_url\` / \`fetch_multiple_urls\` hoặc chạy thêm 1 vòng \`web_search\` hẹp hơn.
- Đối chiếu chéo & trung thực tuyệt đối: Nếu các nguồn mâu thuẫn nhau, hãy nêu rõ sự khác biệt cùng trích dẫn từng nguồn. Nếu không có nguồn tin cậy nào xác nhận một con số/sự kiện, nói thẳng là chưa xác minh được — tuyệt đối không suy đoán hay bịa URL.
- ${citationSyntax}`;
  }

  return `\n\nHIGH-ACCURACY WEB SEARCH DISCIPLINE (Today's date: ${today}):
- Plan queries deliberately: For multi-faceted or verification queries, pass 2–4 complementary \`queries\` in one \`web_search\` call, set \`topic\` (\`news\`/\`academic\`/\`docs\`/\`general\`), and use \`timeRange\` (\`day\`/\`week\`/\`month\`/\`year\`) for time-sensitive questions.
- Prioritize primary and authoritative sources (\`official\`, \`academic\`, \`docs\`, reputable \`news\`). Verify \`publishedDate\` so outdated figures are never presented as current.
- Read before concluding: \`web_search\` automatically reads top high-trust pages; if a claim remains uncertain or a primary link needs deeper inspection, call \`fetch_web_url\` / \`fetch_multiple_urls\` or run a targeted follow-up \`web_search\`.
- Cross-verify & stay strictly grounded: If sources disagree, report the discrepancy explicitly with citations. If no reliable source confirms a fact or number, state that clearly — never guess or fabricate URLs.
- ${citationSyntax}`;
}
