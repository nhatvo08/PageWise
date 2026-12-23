import { describe, expect, it } from "vitest";
import { MockLanguageModelV3 } from "ai/test";
import {
  buildSubAgentTool,
  filterSafeSubAgentTools,
} from "@/features/chat/server";

describe("Phase 4: Lightweight Sub-Agent Runner & Safe Tool Isolation", () => {
  it("strips dangerous, review, and recursive tools from sub-agent toolsets", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mixed: Record<string, any> = {
      read_document_units: { execute: async () => ({ ok: true }) },
      search_user_notes: { execute: async () => ({ ok: true }) },
      propose_create_note: { execute: async () => ({ ok: true }) },
      propose_delete_note: { execute: async () => ({ ok: true }) },
      run_workspace_js: { execute: async () => ({ ok: true }) },
      delegate_subagent: { execute: async () => ({ ok: true }) },
      read_tool_output: { execute: async () => ({ ok: true }) },
    };

    const safe = filterSafeSubAgentTools(mixed);
    expect(Object.keys(safe).sort()).toEqual([
      "read_document_units",
      "search_user_notes",
    ]);
  });

  it("emits running/error lifecycle progress cleanly when sub-agent runs", async () => {
    const events: Array<{ status: string; role: string }> = [];
    // Minimal mock model that triggers a clean error path to verify error containment
    const mockModel = new MockLanguageModelV3({
      doGenerate: async () => {
        throw new Error("Mock sub-agent failure");
      },
    });

    const subTool = buildSubAgentTool({
      model: mockModel,
      availableTools: {},
      locale: "en",
      onProgress: (ev) => events.push({ status: ev.status, role: ev.role }),
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (subTool.delegate_subagent as any).execute({
      role: "Document Researcher",
      task: "Summarize key findings from chapter 3",
    });

    expect(result.ok).toBe(false);
    expect(result.__pwSubAgent.status).toBe("error");
    expect(events.map((e) => e.status)).toEqual(["running", "error"]);
  });
});
