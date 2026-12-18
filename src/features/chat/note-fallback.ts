import { createId } from "@/lib/utils";
import type { ChatActionCardPart } from "./types";

// A text-only response is still a draft. Never infer an edit target from prose.
export function draftNoteFromReply(request: string, reply: string, unitIndex?: number): ChatActionCardPart | null {
  const intent = request.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const explicitTool =
    intent.includes("propose_create_note") || /^\/note\b/.test(intent);
  if (!explicitTool) {
    const negative =
      /\b(?:dung|khong can|khong muon|khong yeu cau|do not|don't|dont|never|no need to|without)\b/.test(
        intent
      );
    const question =
      /\?\s*$/.test(intent) ||
      /^(?:how|what|why|where|when|which|can|could|should|is|are|do|does|did|lam sao|lam the nao|cach|tai sao|vi sao|gi|the nao|khi nao|bao gio|co nen|nen)\b/.test(
        intent
      );
    const imperative =
      /^(?:(?:hay|giup(?: minh| toi)?|please|ban co the|can you|could you|would you|minh muon(?: ban)?|toi muon(?: ban)?|i want(?: you)? to|i'd like(?: you)? to)\s+)*(?:tao|viet|soan|ghi|luu|tong hop|create|write|save|make|draft|take)\b/.test(
        intent
      );
    if (negative || question || !imperative) return null;
    if (!/\b(?:notes?|ghi chu|ban dac ta|spec|tai lieu)\b/.test(intent)) {
      return null;
    }
  }
  const contentMarkdown = reply.trim();
  if (!contentMarkdown || contentMarkdown.length > 200000) return null;
  const heading = contentMarkdown.match(/^#{1,4}\s+(.+)$/m)?.[1];
  const title = (heading || contentMarkdown.split("\n")[0]).trim().slice(0, 120);
  return {
    type: "action-card", id: createId("act"), status: "pending",
    data: { kind: "create_note", fromReply: true, title, contentMarkdown,
      unitIndex: unitIndex ?? null, category: "key_idea", tags: ["ai-chat"] },
  };
}
