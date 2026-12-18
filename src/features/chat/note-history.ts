import { safeJsonParse } from "@/lib/utils";
import type { ChatMessagePart } from "./types";
import { isNoteAction } from "./note-actions";

// Keep tool-only turns meaningful without replaying private note bodies.
export function noteHistoryText(content: string, partsJson: string) {
  const parts = safeJsonParse<ChatMessagePart[]>(partsJson, []);
  const receipts = parts.flatMap((part) => {
    if (part.type !== "action-card" || !isNoteAction(part.data)) return [];
    const saved = part.status === "saved" && part.savedTarget;
    return [JSON.stringify({
      action: part.data.kind, title: part.data.title.slice(0, 180),
      status: part.status ?? "pending", target: saved || undefined,
    })];
  });
  return receipts.length ? [content, ...receipts].filter(Boolean).join("\n") : content;
}
