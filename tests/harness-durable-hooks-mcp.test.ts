import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { getDb, resetDbForTests } from "@/db";
import { CHAT_HOOK_EVENTS, chatHookRegistry } from "@/core";
import {
  finishRunTrace,
  getRunTraceById,
  GoalLoopBudgetGuard,
  listRunTracesForSession,
  normalizeGoalLoopConfig,
  parseGoalSlashCommand,
  partitionLazyMcpTools,
  recordRunTraceStep,
  runGoalVerificationLoop,
  startRunTrace,
} from "@/features/chat/server";
import { runChatHooks } from "@/features/chat-extensions/server";

let tmpDir: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-m4-durable-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
  getDb();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Milestone 4: Durable SQLite Run Traces", () => {
  it("persists run traces, ordered steps, micro-USD cost, and retrieves by session", () => {
    startRunTrace({
      id: "run_trace_1",
      sessionId: "ses_trace_1",
      surface: "standalone",
      assistantMessageId: "msg_a1",
      executionMode: "autonomous",
      goalConfig: normalizeGoalLoopConfig({ goal: "Ship report", maxIterations: 3 }),
    });

    recordRunTraceStep({
      runId: "run_trace_1",
      stepIndex: 0,
      kind: "tool",
      name: "search_library_documents",
      status: "done",
      durationMs: 42,
      summary: "Found 3 docs",
    });
    recordRunTraceStep({
      runId: "run_trace_1",
      stepIndex: 1,
      kind: "verify",
      name: "verifier_subagent",
      status: "done",
      durationMs: 120,
      summary: "VERDICT: PASS",
    });

    finishRunTrace({
      runId: "run_trace_1",
      status: "completed",
      totalSteps: 2,
      inputTokens: 1800,
      outputTokens: 640,
      cacheReadTokens: 1200,
      estimatedCostUsd: 0.012345,
      compactionCount: 1,
      doomLoopTrips: 0,
    });

    const fetched = getRunTraceById("run_trace_1");
    expect(fetched).not.toBeNull();
    expect(fetched!.status).toBe("completed");
    expect(fetched!.cacheReadTokens).toBe(1200);
    expect(fetched!.estimatedCostUsd).toBeCloseTo(0.012345, 5);
    expect(fetched!.steps?.map((s) => s.kind)).toEqual(["tool", "verify"]);

    const list = listRunTracesForSession("ses_trace_1");
    expect(list.length).toBe(1);
    expect(list[0].id).toBe("run_trace_1");
  });
});

describe("Milestone 4: /goal Verification Loop & Budget Enforcement", () => {
  it("parses /goal command and enforces hard iteration, token, and wall-time caps", async () => {
    const parsed = parseGoalSlashCommand(
      "/goal Build benchmark chart --max-iter 99 --criteria All unit tests pass"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.goal).toBe("Build benchmark chart");
    expect(parsed!.maxIterations).toBe(8); // hard-clamped to 8
    expect(parsed!.acceptanceCriteria).toBe("All unit tests pass");

    // 1. Terminates early when verifier passes on iteration 2
    let attempts = 0;
    const passRun = await runGoalVerificationLoop({
      config: normalizeGoalLoopConfig({ goal: "Fix bug", maxIterations: 5 }),
      executeAttempt: async ({ iteration }) => {
        attempts += 1;
        return { output: `attempt_${iteration}`, tokensUsed: 1000 };
      },
      verifyAttempt: async ({ iteration }) =>
        iteration >= 2
          ? { passed: true, reason: "Verified PASS" }
          : { passed: false, reason: "Still failing", feedback: "Handle edge case" },
    });
    expect(attempts).toBe(2);
    expect(passRun.finalVerdict.passed).toBe(true);
    expect(passRun.totalTokens).toBe(2000);

    // 2. Halts deterministically at max_iterations cap
    const cappedRun = await runGoalVerificationLoop({
      config: normalizeGoalLoopConfig({ goal: "Never passes", maxIterations: 3 }),
      executeAttempt: async ({ iteration }) => ({ output: `try_${iteration}`, tokensUsed: 500 }),
      verifyAttempt: async () => ({ passed: false, reason: "Fail" }),
    });
    expect(cappedRun.finalVerdict.passed).toBe(false);
    expect(cappedRun.finalVerdict.budgetExhausted).toBe(true);
    expect(cappedRun.finalVerdict.exhaustionReason).toBe("max_iterations");

    // 3. Enforces wall-time and token caps on GoalLoopBudgetGuard
    const guard = new GoalLoopBudgetGuard(
      normalizeGoalLoopConfig({ goal: "Budget", maxIterations: 5, maxWallMs: 10_000, maxTotalTokens: 4_000 }),
      1_000
    );
    guard.recordIteration(4_500);
    expect(guard.checkCanStartNext({ now: 2_000 })).toEqual({
      allowed: false,
      exhaustionReason: "max_tokens",
    });

    const timeGuard = new GoalLoopBudgetGuard(
      normalizeGoalLoopConfig({ goal: "Time", maxIterations: 5, maxWallMs: 10_000 }),
      1_000
    );
    expect(timeGuard.checkCanStartNext({ now: 12_000 })).toEqual({
      allowed: false,
      exhaustionReason: "max_wall_ms",
    });
  });
});

describe("Milestone 4: 10-Event Lifecycle Hooks & MCP Lazy Discovery", () => {
  it("supports all 10 lifecycle hook events including on_stop continueWithFeedback", async () => {
    expect(CHAT_HOOK_EVENTS.length).toBe(10);
    expect(CHAT_HOOK_EVENTS).toContain("session_start");
    expect(CHAT_HOOK_EVENTS).toContain("pre_compact");
    expect(CHAT_HOOK_EVENTS).toContain("subagent_start");
    expect(CHAT_HOOK_EVENTS).toContain("subagent_stop");
    expect(CHAT_HOOK_EVENTS).toContain("on_stop");

    const unregister = chatHookRegistry.register({
      id: "test.m4.on_stop_verifier",
      event: "on_stop",
      priority: 1,
      run: async (val) => ({
        value: val,
        continueWithFeedback: "Add citation before finishing.",
      }),
    });
    try {
      const res = await runChatHooks([], "on_stop", "draft answer");
      expect(res.continueWithFeedback).toBe("Add citation before finishing.");
    } finally {
      unregister();
    }
  });

  it("defers surplus MCP tools into lazy discovery while keeping priority MCP tools eager", () => {
    const dummy = () =>
      tool({
        description: "mcp tool",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      });

    const allTools: ToolSet = {
      read_document_excerpt: dummy(),
      mcp_github_search: dummy(),
      mcp_github_issues: dummy(),
      mcp_github_pr: dummy(),
      mcp_notion_search: dummy(),
      mcp_notion_page: dummy(),
      mcp_slack_send: dummy(),
      mcp_slack_list: dummy(),
      mcp_linear_issue: dummy(),
    };

    const part = partitionLazyMcpTools({
      allTools,
      priorityTools: ["mcp_linear_issue"],
      maxEagerMcpTools: 3,
      locale: "en",
    });

    expect(Object.keys(part.eagerTools)).toContain("read_document_excerpt");
    expect(Object.keys(part.eagerTools)).toContain("mcp_linear_issue");
    expect(part.deferredMcpToolNames.length).toBe(5);
    expect(part.directoryPromptHint).toContain("MCP Lazy Discovery");
  });
});
