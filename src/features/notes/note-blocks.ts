// A block marker is either the last token of a paragraph/list item or a
// separate line after the block. Scan the masked text, return original Markdown.
export function extractNoteBlocks(content: string, masked: string) {
  const lines = content.split(/\r?\n/);
  const scan = masked.split(/\r?\n/);
  const result: { id: string; line: number; content: string }[] = [];
  const marker = /(?:^|\s)\^([a-zA-Z0-9-]+)\s*$/;
  const boundary = /^\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s)/;
  for (let i = 0; i < scan.length; i++) {
    const match = marker.exec(scan[i]);
    if (!match || !marker.test(lines[i])) continue;
    const before = lines[i].replace(marker, "").trimEnd();
    let end = i;
    if (!before.trim()) {
      while (--end >= 0 && !lines[end].trim()) { /* skip the separator */ }
      if (end < 0 || !scan[end].trim() || marker.test(scan[end])) continue;
    }
    let start = end;
    while (start > 0 && lines[start - 1].trim() && !marker.test(scan[start - 1])) {
      if (before.trim() && boundary.test(lines[start])) break;
      if (/^#{1,6}\s/.test(lines[start - 1])) break;
      if (lines[start].startsWith(">") !== lines[start - 1].startsWith(">")) break;
      start--;
    }
    const body = lines.slice(start, end + 1);
    if (end === i) body[body.length - 1] = before;
    result.push({ id: match[1], line: start + 1, content: body.join("\n").trim() });
  }
  return result;
}
