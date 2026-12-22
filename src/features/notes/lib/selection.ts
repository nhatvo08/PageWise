import type { NoteAiResultState } from "../schemas";

// CodeMirror offsets are UTF-16 positions with LF line endings.
export function replaceNoteSelection(
  current: string,
  result: NoteAiResultState | null,
  selected: string,
  replacement: string
): string | null {
  const start = result?.selectionStart;
  if (!selected || !replacement.trim() || start === undefined || start < 0 ||
      result?.sourceContent !== current) return null;
  const text = current.replace(/\r\n?/g, "\n");
  if (!text.startsWith(selected, start)) return null;
  return text.slice(0, start) + replacement + text.slice(start + selected.length);
}
