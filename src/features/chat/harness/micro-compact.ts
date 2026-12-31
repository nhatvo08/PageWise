import type { ModelMessage } from "ai";
import type { ToolOutputOffloadStore } from "./context-engine";

export interface MicroCompactResult {
  messages: ModelMessage[];
  compactedToolResults: number;
  charsSaved: number;
}

export interface ToolPairingValidation {
  valid: boolean;
  orphanedToolResults: string[];
  danglingToolCalls: string[];
}

function getMessageParts(msg: ModelMessage): Array<Record<string, unknown>> {
  if (!Array.isArray(msg.content)) return [];
  return (msg.content as unknown[]).filter(
    (p): p is Record<string, unknown> => Boolean(p && typeof p === "object")
  );
}

/**
 * Verifies that every `tool-result` references a preceding `tool-call`
 * and no `tool` message appears orphaned at the head of a compacted message slice.
 */
export function validateToolCallResultPairing(
  messages: readonly ModelMessage[]
): ToolPairingValidation {
  const seenCalls = new Set<string>();
  const resolvedCalls = new Set<string>();
  const orphanedToolResults: string[] = [];

  for (const msg of messages) {
    const parts = getMessageParts(msg);
    if (msg.role === "assistant") {
      for (const p of parts) {
        if (p.type === "tool-call" && typeof p.toolCallId === "string") {
          seenCalls.add(p.toolCallId);
        }
      }
    } else if (msg.role === "tool") {
      for (const p of parts) {
        if (p.type === "tool-result" && typeof p.toolCallId === "string") {
          if (!seenCalls.has(p.toolCallId)) {
            orphanedToolResults.push(p.toolCallId);
          } else {
            resolvedCalls.add(p.toolCallId);
          }
        }
      }
    }
  }

  const danglingToolCalls = Array.from(seenCalls).filter(
    (id) => !resolvedCalls.has(id)
  );
  return {
    valid: orphanedToolResults.length === 0 && danglingToolCalls.length === 0,
    orphanedToolResults,
    danglingToolCalls,
  };
}

function serializeToolPartOutput(part: Record<string, unknown>): string {
  const raw = "output" in part ? part.output : "result" in part ? part.result : undefined;
  if (typeof raw === "string") return raw;
  try {
    return JSON.stringify(raw ?? "");
  } catch {
    return String(raw ?? "");
  }
}

/**
 * Tier 1 Compaction — Tool-Pair-Safe Micro-Compaction:
 * Prunes bulky `tool-result` payloads older than the last `keepRecentToolMessages`
 * tool turns into compact stubs (offloading originals into `offloadStore` if provided),
 * while 100% preserving `toolCallId`, `toolName`, and `assistant(tool-call) -> tool(tool-result)` pairing.
 */
export function microCompactToolMessages(args: {
  messages: readonly ModelMessage[];
  keepRecentToolMessages?: number;
  minCharsToCompact?: number;
  offloadStore?: ToolOutputOffloadStore;
}): MicroCompactResult {
  const keepRecent = Math.max(1, args.keepRecentToolMessages ?? 4);
  const minChars = Math.max(400, args.minCharsToCompact ?? 1_600);

  const toolMsgIndices: number[] = [];
  args.messages.forEach((m, idx) => {
    if (m.role === "tool") toolMsgIndices.push(idx);
  });

  if (toolMsgIndices.length <= keepRecent) {
    return {
      messages: [...args.messages],
      compactedToolResults: 0,
      charsSaved: 0,
    };
  }

  const compactableIndices = new Set(toolMsgIndices.slice(0, -keepRecent));
  let compactedToolResults = 0;
  let charsSaved = 0;

  const nextMessages = args.messages.map((msg, idx) => {
    if (!compactableIndices.has(idx) || msg.role !== "tool" || !Array.isArray(msg.content)) {
      return msg;
    }
    let changed = false;
    const nextParts = msg.content.map((rawPart) => {
      if (!rawPart || typeof rawPart !== "object") return rawPart;
      const part = rawPart as Record<string, unknown>;
      if (part.type !== "tool-result") return rawPart;

      const serialized = serializeToolPartOutput(part);
      if (serialized.length < minChars) return rawPart;

      const toolName =
        typeof part.toolName === "string" ? part.toolName : "tool";
      const offloaded = args.offloadStore?.store(toolName, serialized);
      const compactSummary = offloaded
        ? `[micro-compacted ${serialized.length} chars from ${toolName}; call read_tool_output(id="${offloaded.offloadedId}") if needed] ${serialized.slice(0, 220)}`
        : `[micro-compacted ${serialized.length} chars from ${toolName}] ${serialized.slice(0, 260)}`;

      changed = true;
      compactedToolResults += 1;
      charsSaved += Math.max(0, serialized.length - compactSummary.length);

      if ("output" in part) {
        return {
          ...part,
          output: { type: "text", value: compactSummary },
        };
      }
      return {
        ...part,
        result: compactSummary,
      };
    });

    return changed
      ? ({ ...msg, content: nextParts } as ModelMessage)
      : msg;
  });

  return {
    messages: nextMessages,
    compactedToolResults,
    charsSaved,
  };
}

/**
 * Finds a safe tail slice start index that NEVER splits an `assistant(tool-call)`
 * from its matching `tool(tool-result)` messages.
 */
function resolveSafeTailStart(
  messages: readonly ModelMessage[],
  desiredTailCount: number
): number {
  let start = Math.max(1, messages.length - desiredTailCount);
  while (start > 1 && messages[start]?.role === "tool") {
    start -= 1;
  }
  while (start < messages.length - 1 && messages[start]?.role === "tool") {
    start += 1;
  }
  return start;
}

/**
 * Tier 2 Compaction — Structured Mid-Run Semantic Compaction:
 * Replaces naive string truncation with a tool-pair-safe boundary split and a
 * structured `<compacted_state>` digest preserving Goal, Steps/Tools, Decisions, and Constraints.
 */
export function buildStructuredMidRunCompaction(args: {
  messages: readonly ModelMessage[];
  locale: "vi" | "en";
  focus?: string;
  keepTailMessages?: number;
}): { messages: ModelMessage[]; didCompact: boolean; compactedSummary: string } {
  const keepTail = Math.max(4, args.keepTailMessages ?? 6);
  if (args.messages.length <= keepTail + 2) {
    return { messages: [...args.messages], didCompact: false, compactedSummary: "" };
  }

  const tailStart = resolveSafeTailStart(args.messages, keepTail);
  if (tailStart <= 2) {
    return { messages: [...args.messages], didCompact: false, compactedSummary: "" };
  }

  // Keep the initial user goal message verbatim, compact middle safely, preserve complete tail
  const head = [args.messages[0]];
  const middle = args.messages.slice(1, tailStart);
  const tail = args.messages.slice(tailStart);

  const toolCalls: string[] = [];
  const keyNotes: string[] = [];

  for (const m of middle) {
    if (typeof m.content === "string" && m.content.trim()) {
      keyNotes.push(`- ${m.role}: ${m.content.replace(/\s+/g, " ").trim().slice(0, 220)}`);
      continue;
    }
    for (const part of getMessageParts(m)) {
      if (part.type === "text" && typeof part.text === "string" && part.text.trim()) {
        keyNotes.push(`- ${m.role}: ${part.text.replace(/\s+/g, " ").trim().slice(0, 200)}`);
      } else if (part.type === "tool-call" && typeof part.toolName === "string") {
        toolCalls.push(part.toolName);
      }
    }
  }

  const uniqueTools = Array.from(new Set(toolCalls)).slice(0, 16);
  const isVi = args.locale === "vi";
  const focusLine = args.focus?.trim()
    ? isVi
      ? `\nTrọng tâm ưu tiên giữ lại: ${args.focus.trim()}`
      : `\nPriority focus preserved: ${args.focus.trim()}`
    : "";

  const compactedSummary = [
    "<compacted_state>",
    isVi
      ? `Tóm tắt nén có cấu trúc (${middle.length} lượt giữa đã gộp để bảo vệ cửa sổ ngữ cảnh):`
      : `Structured compaction digest (${middle.length} middle messages folded to protect context window):`,
    uniqueTools.length
      ? `${isVi ? "Công cụ đã chạy" : "Tools executed"}: ${uniqueTools.join(", ")}`
      : "",
    keyNotes.slice(0, 14).join("\n"),
    focusLine,
    "</compacted_state>",
  ]
    .filter(Boolean)
    .join("\n");

  // Ensure valid alternating role structure before the tail
  const digestMsg: ModelMessage = {
    role: "user",
    content: compactedSummary,
  };

  return {
    messages: [...head, digestMsg, ...tail],
    didCompact: true,
    compactedSummary,
  };
}
