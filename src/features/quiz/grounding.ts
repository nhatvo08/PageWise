export function verifyQuizSource(
  question: { documentId?: string; unitIndex?: number },
  documentId: string, units: ReadonlySet<number>
) {
  return (question.documentId === undefined || question.documentId === documentId) &&
    question.unitIndex !== undefined && question.unitIndex > 0 && units.has(question.unitIndex);
}

// Track offsets from trusted source rows so user text cannot forge another unit marker.
export function quizContext(
  rows: { unitIndex: number; unitLabel: string; content: string }[],
  limit: number, units: Set<number>
) {
  let text = "";
  for (const row of rows) {
    if (!row.content.trim()) continue;
    const header = (text ? "\n\n" : "") + "[" + row.unitLabel + " | unitIndex=" + row.unitIndex + "]\n";
    if (text.length + header.length >= limit) break;
    const excerpt = row.content.slice(0, limit - text.length - header.length);
    if (excerpt.trim()) units.add(row.unitIndex);
    text += header + excerpt;
  }
  return text;
}
