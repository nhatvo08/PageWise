import { describe, expect, it } from "vitest";
import {
  buildReadToolOutputTool,
  compactConversationHistory,
  computeContextBudget,
  extractXmlAndFencedToolCalls,
  repairToolArgsObject,
  shapeToolsForModel,
  ToolOutputOffloadStore,
} from "@/features/chat/server";

describe("Phase 2: Dynamic Context Engine & Model Recovery", () => {
  it("computes real token budget breakdown and utilization ratio", () => {
    const budget = computeContextBudget({
      contextWindow: 32_000,
      systemText: "S".repeat(3600), // ~1000 tokens
      ragText: "R".repeat(7200), // ~2000 tokens
      messages: [
        { role: "user", content: "Hello world" },
        { role: "assistant", content: "Hi there!" },
      ],
      offloadedOutputs: 2,
    });

    expect(budget.contextWindow).toBe(32_000);
    expect(budget.systemTokens).toBe(1000);
    expect(budget.ragTokens).toBe(2000);
    expect(budget.totalEstimatedTokens).toBeGreaterThan(3000);
    expect(budget.utilizationRatio).toBeGreaterThan(0.09);
    expect(budget.utilizationRatio).toBeLessThan(0.2);
    expect(budget.offloadedOutputs).toBe(2);
  });

  it("offloads oversized tool outputs and reads slices via read_tool_output", async () => {
    const store = new ToolOutputOffloadStore({ thresholdChars: 2000 });
    const bigPayload = "HEADER_" + "X".repeat(5000) + "_FOOTER";
    const stored = store.store("read_workspace_file", bigPayload);

    expect(stored.offloadedId).toBe("out_1");
    expect(stored.totalChars).toBe(bigPayload.length);
    expect(stored.preview).toContain("read_tool_output");
    expect(stored.preview).toContain("HEADER_");
    expect(stored.preview).toContain("_FOOTER");

    const tools = buildReadToolOutputTool(store, "en");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const slice = await (tools.read_tool_output as any).execute({
      id: "out_1",
      offset: 0,
      limit: 500,
    });
    expect(slice.ok).toBe(true);
    expect(slice.content.startsWith("HEADER_")).toBe(true);
    expect(slice.hasMore).toBe(true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const missing = await (tools.read_tool_output as any).execute({
      id: "out_999",
      offset: 0,
      limit: 500,
    });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain("out_1");
  });

  it("compacts long conversation history deterministically when exceeding token budget", async () => {
    const messages = Array.from({ length: 14 }, (_, idx) => ({
      role: (idx % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `Turn ${idx}: ` + "content ".repeat(60),
    }));

    const res = await compactConversationHistory({
      messages,
      maxHistoryTokens: 500,
      keepRecentMessages: 6,
      locale: "en",
    });

    expect(res.didCompact).toBe(true);
    expect(res.messages.length).toBeLessThanOrEqual(6);
    expect(res.messages[0].role).toBe("user");
    expect(res.compactedSummary).toContain("Turn 0");
  });

  it("extracts XML <tool_call> and fenced ```tool_call blocks", () => {
    const xmlText = `Let me check.\n<tool_call>{"name":"read_document_units","arguments":{"unitIndex":3}}</tool_call>\nDone.`;
    const res1 = extractXmlAndFencedToolCalls(xmlText);
    expect(res1.hadMarkup).toBe(true);
    expect(res1.calls).toHaveLength(1);
    expect(res1.calls[0].name).toBe("read_document_units");
    expect(res1.calls[0].args).toEqual({ unitIndex: 3 });
    expect(res1.cleanedText).not.toContain("<tool_call>");

    const fencedText = "```tool_call\n{\"tool\":\"search_user_notes\",\"args\":{\"query\":\"fsrs\"}}\n```";
    const res2 = extractXmlAndFencedToolCalls(fencedText);
    expect(res2.hadMarkup).toBe(true);
    expect(res2.calls[0].name).toBe("search_user_notes");
    expect(res2.calls[0].args).toEqual({ query: "fsrs" });
  });

  it("repairs stringified JSON, boolean, and numeric tool arguments", () => {
    const repaired = repairToolArgsObject({
      unitIndex: "12",
      includeNotes: "true",
      tags: '["math","exam"]',
      title: "Normal string",
    });
    expect(repaired).toEqual({
      unitIndex: 12,
      includeNotes: true,
      tags: ["math", "exam"],
      title: "Normal string",
    });
  });

  it("shapes tool sets according to model capabilities and caps excess tools", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const manyTools: Record<string, any> = {
      read_tool_output: {},
      read_document_units: {},
      z_low_priority_1: {},
      z_low_priority_2: {},
      z_low_priority_3: {},
      z_low_priority_4: {},
    };

    const shaped = shapeToolsForModel(
      manyTools,
      { supportsFunctionCalling: true, providerType: "openai-compatible" },
      { maxTools: 4 }
    );
    expect(shaped.trimmedCount).toBe(2);
    expect(Object.keys(shaped.tools ?? {})).toContain("read_tool_output");
    expect(Object.keys(shaped.tools ?? {})).toContain("read_document_units");

    const disabled = shapeToolsForModel(manyTools, {
      supportsFunctionCalling: false,
      providerType: "openai-compatible",
    });
    expect(disabled.tools).toBeUndefined();
    expect(disabled.trimmedCount).toBe(6);
  });
});
