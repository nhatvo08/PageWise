import { describe, expect, it } from "vitest";
import {
  evaluateToolPermission,
  resolveToolRiskLevel,
  toolRiskRegistry,
} from "@/core";
import {
  createHarnessLoopController,
  DoomLoopGuard,
  fingerprintToolCall,
  resolveDynamicStepBudget,
  wrapToolsWithHarness,
  registerChatRun,
  createChatRunStreamResponse,
  resetChatRunManagerForTests,
  tryExtractCodeExecution,
} from "@/features/chat/server";

describe("Phase 1: Core Agent Harness contracts, guardrails & bugfixes", () => {
  it("classifies tool risk levels and evaluates session permission policies", () => {
    expect(resolveToolRiskLevel("read_document_units")).toBe("safe");
    expect(resolveToolRiskLevel("propose_create_note")).toBe("review");
    expect(resolveToolRiskLevel("run_workspace_js")).toBe("review");
    expect(resolveToolRiskLevel("propose_delete_note")).toBe("dangerous");

    expect(evaluateToolPermission("read_document_units")).toEqual({
      decision: "allow",
      riskLevel: "safe",
    });
    expect(evaluateToolPermission("propose_create_note")).toEqual({
      decision: "ask",
      riskLevel: "review",
    });
    expect(
      evaluateToolPermission("propose_create_note", {
        autoApproveSafeWrites: true,
      })
    ).toEqual({
      decision: "allow",
      riskLevel: "review",
    });
    // Dangerous tools still require explicit approval even with autoApproveSafeWrites
    expect(
      evaluateToolPermission("propose_delete_note", {
        autoApproveSafeWrites: true,
      })
    ).toEqual({
      decision: "ask",
      riskLevel: "dangerous",
    });
    expect(
      evaluateToolPermission("propose_delete_note", {
        alwaysAllowTools: ["propose_delete_note"],
      })
    ).toEqual({
      decision: "allow",
      riskLevel: "dangerous",
    });
    expect(
      evaluateToolPermission("read_document_units", {
        deniedTools: ["read_document_units"],
      })
    ).toEqual({
      decision: "deny",
      riskLevel: "safe",
    });

    // Registry override takes precedence
    const unregister = toolRiskRegistry.register({
      id: "test.custom-risk",
      toolName: "custom_safe_tool",
      riskLevel: "dangerous",
    });
    try {
      expect(resolveToolRiskLevel("custom_safe_tool")).toBe("dangerous");
    } finally {
      unregister();
    }
  });

  it("detects identical repeated tool calls and consecutive error bursts in DoomLoopGuard", () => {
    expect(fingerprintToolCall("search", { b: 2, a: 1 })).toBe(
      fingerprintToolCall("search", { a: 1, b: 2 })
    );

    const guard = new DoomLoopGuard({ maxIdenticalCalls: 3, maxConsecutiveErrors: 3 });
    expect(guard.checkBeforeCall("search", { q: "x" }).action).toBe("allow");
    guard.recordResult("search", { q: "x" }, true);

    expect(guard.checkBeforeCall("search", { q: "x" }).action).toBe("allow");
    guard.recordResult("search", { q: "x" }, true);

    // 3rd identical call is blocked and trips doom loop
    const third = guard.checkBeforeCall("search", { q: "x" }, "en");
    expect(third.action).toBe("block");
    expect(third.tripped).toBe(true);
    expect(guard.isTripped).toBe(true);

    // Consecutive error streak
    const errGuard = new DoomLoopGuard({ maxConsecutiveErrors: 3 });
    errGuard.recordResult("a", { n: 1 }, false);
    errGuard.recordResult("b", { n: 2 }, false);
    errGuard.recordResult("c", { n: 3 }, false);
    expect(errGuard.isTripped).toBe(true);
    expect(errGuard.checkBeforeCall("d", { n: 4 }).action).toBe("block");
  });

  it("wraps tools with exception containment, oversized output capping, and action-card preservation", async () => {
    const controller = createHarnessLoopController({
      maxSteps: 6,
      hasTools: true,
      locale: "en",
    });

    let sawAfterTool = false;
    const rawTools = {
      crashing_tool: {
        execute: async () => {
          throw new Error("Simulated tool crash");
        },
      },
      huge_tool: {
        execute: async () => ({
          ok: true,
          content: "A".repeat(2000),
        }),
      },
      card_tool: {
        execute: async () => ({
          ok: true,
          __pwActionCard: { kind: "create_note", title: "Big", content: "B".repeat(2000) },
        }),
      },
    };

    const wrapped = wrapToolsWithHarness({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tools: rawTools as any,
      locale: "en",
      doomLoopGuard: controller.doomLoopGuard,
      loopState: controller.state,
      maxOutputChars: 500,
      middlewares: [
        {
          id: "test.after",
          afterTool: ({ output }) => {
            sawAfterTool = true;
            return output;
          },
        },
      ],
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const crashRes = await (wrapped.crashing_tool as any).execute({}, { toolCallId: "tc1" });
    expect(crashRes.ok).toBe(false);
    expect(crashRes.error).toContain("Simulated tool crash");
    expect(crashRes.recoveryHint).toBeTruthy();
    expect(sawAfterTool).toBe(true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hugeRes = await (wrapped.huge_tool as any).execute({}, { toolCallId: "tc2" });
    expect(hugeRes.truncated).toBe(true);
    expect(hugeRes.originalChars).toBeGreaterThan(2000);

    // Action cards must never be truncated/corrupted
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cardRes = await (wrapped.card_tool as any).execute({}, { toolCallId: "tc3" });
    expect(cardRes.__pwActionCard).toBeDefined();
    expect(cardRes.truncated).toBeUndefined();
  });

  it("forces final-step answer synthesis via prepareStep activeTools: []", async () => {
    expect(resolveDynamicStepBudget(false, 20)).toBe(1);
    expect(resolveDynamicStepBudget(true, 100)).toBe(24);
    expect(resolveDynamicStepBudget(true, undefined)).toBe(12);

    const controller = createHarnessLoopController({
      maxSteps: 4,
      hasTools: true,
      locale: "vi",
    });

    expect(await controller.prepareStep({ stepNumber: 0 })).toBeUndefined();
    expect(await controller.prepareStep({ stepNumber: 2 })).toBeUndefined();
    // Final step (stepNumber === maxSteps - 1) disables tools so the model must reply
    expect(await controller.prepareStep({ stepNumber: 3 })).toEqual({
      activeTools: [],
    });

    // When doomLoopTripped is true, tools are also disabled immediately
    controller.state.doomLoopTripped = true;
    expect(await controller.prepareStep({ stepNumber: 1 })).toEqual({
      activeTools: [],
    });
  });

  it("coalesces consecutive text-delta events in run-manager replay buffer", async () => {
    resetChatRunManagerForTests();
    const encoder = new TextEncoder();
    const ndjson = [
      JSON.stringify({ type: "text-delta", text: "Hello ", stepIndex: 0 }),
      JSON.stringify({ type: "text-delta", text: "world", stepIndex: 0 }),
      JSON.stringify({ type: "text-delta", text: "!", stepIndex: 0 }),
      JSON.stringify({ type: "done", messageId: "m1", meta: {} }),
    ].join("\n") + "\n";

    const sourceResponse = new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(encoder.encode(ndjson));
          c.close();
        },
      })
    );

    registerChatRun({
      summary: { runId: "run_coal", sessionId: "s1", assistantId: "m1" },
      abortController: new AbortController(),
      sourceResponse,
    });

    // Wait briefly for pumpRunResponse to finish
    await new Promise((r) => setTimeout(r, 30));

    const replay = createChatRunStreamResponse("run_coal");
    const lines = (await replay.text())
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l));

    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual({
      type: "text-delta",
      text: "Hello world!",
      stepIndex: 0,
    });
    expect(lines[1].type).toBe("done");
    resetChatRunManagerForTests();
  });

  it("defaults run_workspace_js code execution language to javascript", () => {
    const part = tryExtractCodeExecution(
      "run_workspace_js",
      { code: "console.log(1 + 1)" },
      { stdout: "2" },
      "tc_js"
    );
    expect(part?.language).toBe("javascript");
    expect(part?.stdout).toBe("2");
  });
});
