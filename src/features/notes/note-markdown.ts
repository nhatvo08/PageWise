import type { NoteItem } from "@/contracts";
import { SAFE_NOTE_PROPERTY_KEY_RE } from "./note-properties";

export type DownloadableNote = Pick<NoteItem, "title" | "content"> & Partial<NoteItem>;

function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

// Keep single-note downloads and Vault archives compatible with the same importer.
export function noteToMarkdown(note: DownloadableNote): string {
  const { tags = [], aliases = [], properties = {} } = note;
  const fm: string[] = ["---"];
  if (note.id) fm.push(`pw_id: ${escapeYaml(note.id)}`);
  fm.push(`title: ${escapeYaml(note.title)}`);
  if (aliases.length > 0) {
    fm.push("aliases:");
    for (const a of aliases) fm.push(`  - ${escapeYaml(a)}`);
  }
  if (tags.length > 0) {
    fm.push("tags:");
    for (const tg of tags) fm.push(`  - ${escapeYaml(tg)}`);
  }
  if (note.category && note.category !== "general") {
    fm.push(`category: ${note.category}`);
  }
  if (note.isPinned) fm.push("pinned: true");
  if (note.dailyDate) fm.push(`daily_date: ${note.dailyDate}`);
  if (note.documentId) {
    const docTitle = note.documentTitle || note.documentId;
    fm.push(`pagewise_document: ${escapeYaml(docTitle)}`);
    fm.push(`pagewise_document_id: ${escapeYaml(note.documentId)}`);
  }
  if (note.unitIndex != null) {
    fm.push(`pagewise_unit: ${note.unitIndex}`);
    if (note.unitLabel) fm.push(`pagewise_unit_label: ${escapeYaml(note.unitLabel)}`);
  }
  for (const [k, v] of Object.entries(properties)) {
    if (
      !SAFE_NOTE_PROPERTY_KEY_RE.test(k) ||
      [
        "pw_id",
        "title",
        "aliases",
        "tags",
        "category",
        "pinned",
        "daily_date",
        "pagewise_document",
        "pagewise_document_id",
        "pagewise_unit",
        "pagewise_unit_label",
        "created",
        "updated",
      ].includes(k)
    ) {
      continue;
    }
    fm.push(`${k}: ${escapeYaml(String(v))}`);
  }
  if (note.createdAt != null) fm.push(`created: ${new Date(note.createdAt).toISOString()}`);
  if (note.updatedAt != null) fm.push(`updated: ${new Date(note.updatedAt).toISOString()}`);
  fm.push("---");
  fm.push("");
  return fm.join("\n") + note.content + (note.content.endsWith("\n") ? "" : "\n");
}
