import { generateText, tool, type LanguageModel, type ModelMessage } from "ai";
import { z } from "zod";
import type { ContextBudgetSnapshot } from "@/core";

const CHARS_PER_TOKEN = 3.6;
const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_OFFLOAD_THRESHOLD_CHARS = 14_000;
const DEFAULT_MAX_OFFLOAD_ENTRIES = 24;

function estimateTokens(text: string | undefined | null): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function estimateMessageTokens(msg: ModelMessage): number {
  if (typeof msg.content === "string") {
    return estimateTokens(msg.content) + 4;
  }
  if (!Array.isArray(msg.content)) return 8;
  let total = 4;
  for (const part of msg.content) {
    if (!part || typeof part !== "object") continue;
    const p = part as Record<string, unknown>;
    if (p.type === "text" && typeof p.text === "string") {
      total += estimateTokens(p.text);
    } else if (p.type === "image") {
      total += 850;
    } else if (p.type === "file") {
      total += 1200;
    } else {
      try {
        total += estimateTokens(JSON.stringify(p));
      } catch {
        total += 64;
      }
    }
  }
  return total;
}

export function computeContextBudget(args: {
  contextWindow?: number | null;
  systemText?: string;
  memoryText?: string;
  ragText?: string;
  messages: ModelMessage[];
  toolOutputChars?: number;
  compacted?: boolean;
  offloadedOutputs?: number;
}): ContextBudgetSnapshot {
  const contextWindow =
    args.contextWindow && args.contextWindow >= 4096
      ? args.contextWindow
      : DEFAULT_CONTEXT_WINDOW;
  const systemTokens = estimateTokens(args.systemText);
  const memoryTokens = estimateTokens(args.memoryText);
  const ragTokens = estimateTokens(args.ragText);
  const historyTokens = args.messages.reduce(
    (sum, m) => sum + estimateMessageTokens(m),
    0
  );
  const toolOutputTokens = Math.ceil((args.toolOutputChars ?? 0) / CHARS_PER_TOKEN);
  const totalEstimatedTokens =
    systemTokens + memoryTokens + ragTokens + historyTokens + toolOutputTokens;
  const utilizationRatio = Math.min(
    1,
    Number((totalEstimatedTokens / contextWindow).toFixed(4))
  );

  return {
    contextWindow,
    systemTokens,
    memoryTokens,
    ragTokens,
    historyTokens,
    toolOutputTokens,
    totalEstimatedTokens,
    utilizationRatio,
    compacted: args.compacted,
    offloadedOutputs: args.offloadedOutputs,
  };
}

export interface OffloadedToolEntry {
  id: string;
  toolName: string;
  totalChars: number;
  content: string;
  createdAt: number;
}

/**
 * Per-run store for oversized tool outputs so the agent loop never blows up
 * the context window. The agent can read back any slice via `read_tool_output`.
 */
export class ToolOutputOffloadStore {
  private readonly entries = new Map<string, OffloadedToolEntry>();
  private readonly order: string[] = [];
  private readonly maxEntries: number;
  private readonly thresholdChars: number;
  private counter = 0;

  constructor(opts?: { thresholdChars?: number; maxEntries?: number }) {
    this.thresholdChars = Math.max(
      2_000,
      opts?.thresholdChars ?? DEFAULT_OFFLOAD_THRESHOLD_CHARS
    );
    this.maxEntries = Math.max(4, opts?.maxEntries ?? DEFAULT_MAX_OFFLOAD_ENTRIES);
  }

  get threshold(): number {
    return this.thresholdChars;
  }

  get size(): number {
    return this.entries.size;
  }

  exportEntries(): OffloadedToolEntry[] {
    return this.order
      .map((id) => this.entries.get(id))
      .filter((e): e is OffloadedToolEntry => Boolean(e));
  }

  importEntries(entries: readonly OffloadedToolEntry[]): void {
    for (const entry of entries.slice(-this.maxEntries)) {
      if (!entry?.id || typeof entry.content !== "string") continue;
      this.entries.set(entry.id, entry);
      if (!this.order.includes(entry.id)) this.order.push(entry.id);
      const match = /^out_(\d+)$/.exec(entry.id);
      if (match) {
        const n = Number(match[1]);
        if (Number.isFinite(n) && n > this.counter) this.counter = n;
      }
    }
  }

  store(toolName: string, content: string): {
    offloadedId: string;
    totalChars: number;
    preview: string;
  } {
    this.counter += 1;
    const id = `out_${this.counter}`;
    const entry: OffloadedToolEntry = {
      id,
      toolName,
      totalChars: content.length,
      content,
      createdAt: Date.now(),
    };
    this.entries.set(id, entry);
    this.order.push(id);
    while (this.order.length > this.maxEntries) {
      const oldest = this.order.shift();
      if (oldest) this.entries.delete(oldest);
    }

    const headLen = Math.min(3_200, Math.floor(this.thresholdChars * 0.35));
    const tailLen = Math.min(1_000, Math.floor(this.thresholdChars * 0.1));
    const preview =
      content.length > headLen + tailLen + 120
        ? `${content.slice(0, headLen)}\n\n...[offloaded ${content.length - headLen - tailLen} chars as ${id}; call read_tool_output(id="${id}", offset=${headLen}, limit=4000) to inspect more]...\n\n${content.slice(-tailLen)}`
        : content;

    return { offloadedId: id, totalChars: content.length, preview };
  }

  readSlice(
    id: string,
    offset = 0,
    limit = 4_000
  ): {
    ok: boolean;
    id: string;
    toolName?: string;
    offset?: number;
    limit?: number;
    totalChars?: number;
    hasMore?: boolean;
    content?: string;
    error?: string;
  } {
    const entry = this.entries.get(id);
    if (!entry) {
      return {
        ok: false,
        id,
        error: `Offloaded output "${id}" not found. Available IDs: ${Array.from(this.entries.keys()).join(", ") || "none"}.`,
      };
    }
    const safeOffset = Math.max(0, Math.min(entry.totalChars, Math.floor(offset)));
    const safeLimit = Math.max(200, Math.min(12_000, Math.floor(limit)));
    const slice = entry.content.slice(safeOffset, safeOffset + safeLimit);
    return {
      ok: true,
      id,
      toolName: entry.toolName,
      offset: safeOffset,
      limit: safeLimit,
      totalChars: entry.totalChars,
      hasMore: safeOffset + slice.length < entry.totalChars,
      content: slice,
    };
  }
}

export function buildReadToolOutputTool(
  store: ToolOutputOffloadStore,
  locale: "vi" | "en"
) {
  return {
    read_tool_output: tool({
      description:
        locale === "vi"
          ? "Đọc thêm nội dung từ kết quả công cụ lớn đã được lưu tạm (offloaded) theo mã ID và vị trí offset."
          : "Read a slice of an offloaded large tool output by its offloadedId and character offset.",
      inputSchema: z.object({
        id: z.string().min(1).describe("The offloadedId returned in the truncated tool preview (e.g. out_1)."),
        offset: z.number().int().min(0).default(0).describe("Character offset to start reading from."),
        limit: z.number().int().min(200).max(12000).default(4000).describe("Maximum characters to return."),
      }),
      execute: async ({ id, offset, limit }) => store.readSlice(id, offset, limit),
    }),
  };
}

export interface CompactHistoryResult {
  messages: ModelMessage[];
  compactedSummary: string;
  didCompact: boolean;
}

/**
 * Structured conversation compaction:
 * Keeps the most recent `keepRecentMessages` verbatim and folds older turns
 * into a structured summary (Goal, Key Facts/Decisions, Open Items) when
 * history exceeds `maxHistoryTokens`.
 */
export async function compactConversationHistory(args: {
  messages: ModelMessage[];
  maxHistoryTokens: number;
  keepRecentMessages?: number;
  existingSummary?: string;
  focus?: string;
  fastModel?: LanguageModel | null;
  locale: "vi" | "en";
  abortSignal?: AbortSignal;
}): Promise<CompactHistoryResult> {
  const keepRecent = Math.max(4, args.keepRecentMessages ?? 8);
  const currentTokens = args.messages.reduce(
    (sum, m) => sum + estimateMessageTokens(m),
    0
  );
  if (
    currentTokens <= args.maxHistoryTokens ||
    args.messages.length <= keepRecent
  ) {
    return {
      messages: args.messages,
      compactedSummary: args.existingSummary ?? "",
      didCompact: false,
    };
  }

  const older = args.messages.slice(0, -keepRecent);
  const recent = args.messages.slice(-keepRecent);

  const transcript = older
    .map((m) => {
      const text =
        typeof m.content === "string"
          ? m.content
          : Array.isArray(m.content)
            ? m.content
                .filter(
                  (p): p is { type: "text"; text: string } =>
                    Boolean(p && typeof p === "object" && "type" in p && p.type === "text" && "text" in p)
                )
                .map((p) => p.text)
                .join(" ")
            : "";
      return `${m.role === "user" ? "User" : "Assistant"}: ${text.slice(0, 360)}`;
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 6_000);

  let compactedSummary = args.existingSummary ?? "";

  if (args.fastModel && transcript && !args.abortSignal?.aborted) {
    try {
      const focusInstruction = args.focus?.trim()
        ? args.locale === "vi"
          ? `\nTRỌNG TÂM ƯU TIÊN GIỮ LẠI: ${args.focus.trim()}`
          : `\nPRIORITY FOCUS TO PRESERVE: ${args.focus.trim()}`
        : "";
      const prompt =
        args.locale === "vi"
          ? `Cập nhật bản nén ngữ cảnh hội thoại có cấu trúc (<= 240 từ, giữ nguyên ngôn ngữ hội thoại) gồm 4 mục ngắn:\n1. Mục tiêu hiện tại\n2. Dữ kiện, quyết định & kết quả đã xác nhận\n3. Tệp / Artifact / Ghi chú đã tạo hoặc sửa\n4. Việc còn dở hoặc câu hỏi mở${focusInstruction}\n\nBẢN NÉN TRƯỚC ĐÓ:\n${compactedSummary || "(trống)"}\n\nCÁC LƯỢT MỚI CẦN GỘP:\n${transcript}`
          : `Update the structured conversation compaction memory (<= 240 words, same language) with 4 crisp sections:\n1. Active Goal\n2. Confirmed Facts, Decisions & Results\n3. Files / Artifacts / Notes Modified\n4. Open Questions / Remaining Work${focusInstruction}\n\nPREVIOUS SUMMARY:\n${compactedSummary || "(none)"}\n\nNEW EXCHANGES TO FOLD IN:\n${transcript}`;
      const res = await generateText({
        maxRetries: 0,
        model: args.fastModel,
        temperature: 0.2,
        maxOutputTokens: 380,
        abortSignal: args.abortSignal,
        prompt,
      });
      if (res.text.trim()) {
        compactedSummary = res.text.trim().slice(0, 1800);
      }
    } catch {
      // Fall back to deterministic extractive snippet below
    }
  }

  if (!compactedSummary && transcript) {
    compactedSummary = transcript.slice(0, 1200);
  }

  // Ensure the kept slice starts with a user message for strict providers (Anthropic)
  const normalizedRecent = [...recent];
  while (normalizedRecent.length > 1 && normalizedRecent[0].role === "assistant") {
    normalizedRecent.shift();
  }

  return {
    messages: normalizedRecent,
    compactedSummary,
    didCompact: true,
  };
}
