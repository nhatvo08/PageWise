import { describe, expect, it, vi } from "vitest";
import { tool, type LanguageModel, type ToolSet } from "ai";
import { z } from "zod";
import { buildSubAgentTool, filterSafeSubAgentTools } from "@/features/chat/server";
import type { SubAgentProgressEvent } from "@/core";

const mockModel = {
  specificationVersion: "v2",
  provider: "mock.test",
  modelId: "mock-subagent",
  defaultObjectGenerationMode: undefined,
  supportedUrls: {},
  doGenerate: vi.fn(async ({ prompt }) => {
    await new Promise((r) => setTimeout(r, 25));
    const text = JSON.stringify(prompt);
    if (text.includes("TRIGGER_FAIL")) {
      throw new Error("Simulated provider failure");
    }
    return {
      content: [{ type: "text", text: `Synthesized result for ${text.slice(0, 40)}` }],
      finishReason: "stop",
      usage: { inputTokens: 10, outputTokens: 12, totalTokens: 22 },
      warnings: [],
    };
  }),
  doStream: vi.fn(),
} as unknown as LanguageModel;

describe("Parallel Sub-agents & Live Progress Tracing", () => {
  it("strips write tools and recursive delegation tools from sub-agent toolset", () => {
    const tools: ToolSet = {
      read_document_units: tool({
        description: "read",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      }),
      search_workspace_library: tool({
        description: "search",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      }),
      propose_create_note: tool({
        description: "write",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      }),
      delegate_subagent: tool({
        description: "recursive",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      }),
      delegate_subagents: tool({
        description: "recursive parallel",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      }),
    };

    const safe = filterSafeSubAgentTools(tools);
    expect(Object.keys(safe).sort()).toEqual([
      "read_document_units",
      "search_workspace_library",
    ]);
  });

  it("fans out up to 4 sub-agents concurrently, streams progress, and tolerates partial failure", async () => {
    const events: SubAgentProgressEvent[] = [];
    const safeTools: ToolSet = {
      search_document_exact: tool({
        description: "search",
        inputSchema: z.object({ q: z.string() }),
        execute: async ({ q }) => ({ ok: true, q }),
      }),
    };

    const bundle = buildSubAgentTool({
      model: mockModel,
      availableTools: safeTools,
      locale: "en",
      onProgress: (ev) => events.push(ev),
    });

    const parallelTool = bundle.delegate_subagents as unknown as {
      execute: (input: {
        tasks: Array<{ role: string; task: string }>;
      }) => Promise<{
        ok: boolean;
        batchId: string;
        completedCount: number;
        failedCount: number;
        results: Array<{ role: string; ok: boolean; durationMs: number }>;
      }>;
    };

    const out = await parallelTool.execute({
      tasks: [
        { role: "Doc A Analyst", task: "Extract main claims from document A" },
        { role: "Doc B Analyst", task: "Extract counter-arguments from document B" },
        { role: "Web Verifier", task: "Verify publication dates across references" },
        { role: "Failing Worker", task: "TRIGGER_FAIL test partial resilience" },
      ],
    });

    expect(out.ok).toBe(true);
    expect(out.batchId).toMatch(/^sbatch_/);
    expect(out.completedCount).toBe(3);
    expect(out.failedCount).toBe(1);
    expect(out.results).toHaveLength(4);
    expect(events.some((e) => e.status === "running")).toBe(true);
    expect(events.filter((e) => e.status === "done")).toHaveLength(3);
    expect(events.filter((e) => e.status === "error")).toHaveLength(1);
  });
});
