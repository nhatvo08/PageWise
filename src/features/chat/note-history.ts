import { safeJsonParse } from "@/lib/utils";
import type { ChatMessagePart } from "./types";
import { isNoteAction } from "./note-actions";

// Keep tool-only turns meaningful without replaying private note bodies.
export function noteHistoryText(content: string, partsJson: string) {
  const parts = safeJsonParse<ChatMessagePart[]>(partsJson, []);
  const receipts = parts.flatMap((part) => {
    if (part.type !== "action-card") return [];
    if (isNoteAction(part.data)) {
      const saved = part.status === "saved" && part.savedTarget;
      return [
        JSON.stringify({
          action: part.data.kind,
          title: part.data.title.slice(0, 180),
          status: part.status ?? "pending",
          target: saved || undefined,
        }),
      ];
    }
    if (part.data.kind === "create_flashcards") {
      return [
        JSON.stringify({
          action: "create_flashcards",
          count: part.data.cards.length,
          status: part.status ?? "pending",
        }),
      ];
    }
    if (part.data.kind === "create_bookmark") {
      return [
        JSON.stringify({
          action: "create_bookmark",
          title: part.data.title.slice(0, 120),
          unitIndex: part.data.unitIndex,
          status: part.status ?? "pending",
        }),
      ];
    }
    if (part.data.kind === "create_highlight") {
      return [
        JSON.stringify({
          action: "create_highlight",
          unitIndex: part.data.unitIndex,
          quote: part.data.exactQuote.slice(0, 120),
          status: part.status ?? "pending",
        }),
      ];
    }
    return [
      JSON.stringify({
        action: part.data.kind,
        status: part.status ?? "pending",
      }),
    ];
  });
  return receipts.length ? [content, ...receipts].filter(Boolean).join("\n") : content;
}
