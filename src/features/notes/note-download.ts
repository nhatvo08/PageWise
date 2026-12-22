import type { Locale } from "@/lib/i18n/translations";
import { truncateUtf8Bytes } from "./schemas";
import { noteToMarkdown, type DownloadableNote } from "./note-markdown";

export type NoteFormat = "md" | "txt" | "html" | "json" | "docx" | "pdf";

export function noteFilename(title: string, format: NoteFormat): string {
  const cleaned = title.normalize("NFC")
    .replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/^\.+|\.+$/g, "").trim();
  const stem = truncateUtf8Bytes(cleaned, 180).replace(/[ .]+$/, "") || "PageWise";
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem);
  return (reserved ? "_" : "") + stem + "." + format;
}

export class WordSizeError extends Error {}

export async function createNoteFile(note: DownloadableNote, format: NoteFormat, locale: Locale) {
  if (format === "md") {
    return new Blob([noteToMarkdown(note)], { type: "text/markdown;charset=utf-8" });
  }
  if (format === "json") {
    return new Blob([JSON.stringify(note, null, 2)], { type: "application/json;charset=utf-8" });
  }
  const { renderNote, plainText, htmlDocument } = await import("./note-render");
  const article = await renderNote(note, format === "html" || format === "pdf");
  if (format === "txt") {
    return new Blob([plainText(article)], { type: "text/plain;charset=utf-8" });
  }
  if (format === "docx") {
    const content = article.outerHTML;
    // Matches the artifact export API. Never silently truncate a draft.
    if (content.length > 1_000_000) throw new WordSizeError();
    const { exportArtifactBinaryApi } = await import("@/features/artifacts");
    return exportArtifactBinaryApi({ format, title: note.title.slice(0, 180), content });
  }
  return new Blob([htmlDocument(article, note.title, locale)], { type: "text/html;charset=utf-8" });
}

export function printNote(html: Blob, title: string) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.style.cssText = "position:fixed;left:-200vw;width:794px;height:1123px;border:0";
  const url = URL.createObjectURL(html);
  function cleanup() {
    frame.remove();
    URL.revokeObjectURL(url);
  }
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return cleanup();
    win.addEventListener("afterprint", cleanup, { once: true });
    win.print();
    // Some browsers omit afterprint on cancellation.
    window.setTimeout(cleanup, 60_000);
  };
  frame.onerror = cleanup;
  frame.src = url;
  document.body.appendChild(frame);
}
