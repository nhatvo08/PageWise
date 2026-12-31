import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  evaluateToolPermission,
  matchesGlobPattern,
  parsePermissionRuleExpression,
  resolveExecutionMode,
  type PermissionRule,
} from "@/core";
import {
  applyExecutionModeToolFilter,
  buildApprovalDiffPreview,
  buildAskUserQuestionTool,
  buildSubmitExecutionPlanTool,
  canRunStatefulResume,
  deletePermissionRule,
  getRunCheckpoint,
  resolveActivePermissionRules,
  resolveRunPlanDecision,
  resolveRunQuestionAnswer,
  saveRunCheckpoint,
  ToolOutputOffloadStore,
  upsertPermissionRule,
} from "@/features/chat/server";

let tmpDir: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-m1-harness-"));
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

describe("Milestone 1: Execution Modes & Plan Mode Read-Only Guard", () => {
  it("resolves 4 execution modes cleanly with legacy fallback", () => {
    expect(resolveExecutionMode({ executionMode: "ask" })).toBe("ask");
    expect(resolveExecutionMode({ executionMode: "plan" })).toBe("plan");
    expect(resolveExecutionMode({ executionMode: "guided" })).toBe("guided");
    expect(resolveExecutionMode({ executionMode: "autonomous" })).toBe("autonomous");
    expect(resolveExecutionMode({ autonomyMode: "autonomous" })).toBe("autonomous");
    expect(resolveExecutionMode({ autoApproveSafeWrites: true })).toBe("autonomous");
    expect(resolveExecutionMode({})).toBe("guided");
  });

  it("physically strips write/dangerous tools in ask and plan modes", () => {
    const dummy = () =>
      tool({
        description: "test",
        inputSchema: z.object({}),
        execute: async () => ({ ok: true }),
      });

    const sampleTools: ToolSet = {
      read_document_page: dummy(),
      search_notes: dummy(),
      create_course: dummy(),
      delete_course: dummy(),
      sandbox_write_file: dummy(),
      sandbox_run_local_command: dummy(),
      submit_execution_plan: dummy(),
      ask_user_question: dummy(),
    };

    const askTools = Object.keys(applyExecutionModeToolFilter(sampleTools, "ask"));
    expect(askTools).toContain("read_document_page");
    expect(askTools).toContain("search_notes");
    expect(askTools).not.toContain("create_course");
    expect(askTools).not.toContain("delete_course");
    expect(askTools).not.toContain("sandbox_write_file");
    expect(askTools).not.toContain("sandbox_run_local_command");
    expect(askTools).not.toContain("submit_execution_plan");

    const planTools = Object.keys(applyExecutionModeToolFilter(sampleTools, "plan"));
    expect(planTools).toContain("read_document_page");
    expect(planTools).toContain("submit_execution_plan");
    expect(planTools).toContain("ask_user_question");
    expect(planTools).not.toContain("create_course");
    expect(planTools).not.toContain("delete_course");
    expect(planTools).not.toContain("sandbox_write_file");
    expect(planTools).not.toContain("sandbox_run_local_command");
  });
});

describe("Milestone 1: Scoped Pattern Permission Rules", () => {
  it("matches glob patterns safely and enforces scope + specificity precedence", () => {
    expect(matchesGlobPattern("npm test*", "npm test -- --run")).toBe(true);
    expect(matchesGlobPattern("npm test*", "rm -rf /")).toBe(false);
    expect(parsePermissionRuleExpression("sandbox_run_local_command(npm test*)")).toEqual({
      toolPattern: "sandbox_run_local_command",
      argPattern: "npm test*",
    });

    const rules: PermissionRule[] = [
      {
        id: "r_global_deny",
        scope: "global",
        toolPattern: "sandbox_run_local_command",
        argPattern: "*",
        decision: "deny",
      },
      {
        id: "r_session_allow_test",
        scope: "session",
        toolPattern: "sandbox_run_local_command",
        argPattern: "npm test*",
        decision: "allow",
      },
    ];

    const allowed = evaluateToolPermission(
      "sandbox_run_local_command",
      { executionMode: "guided", permissionRules: rules },
      undefined,
      { command: "npm test -- unit" }
    );
    expect(allowed.decision).toBe("allow");
    expect(allowed.matchedRuleId).toBe("r_session_allow_test");

    const denied = evaluateToolPermission(
      "sandbox_run_local_command",
      { executionMode: "guided", permissionRules: rules },
      undefined,
      { command: "del important.txt" }
    );
    expect(denied.decision).toBe("deny");
    expect(denied.matchedRuleId).toBe("r_global_deny");
  });

  it("persists, deduplicates, resolves, and deletes scoped rules in SQLite", () => {
    const now = Date.now();
    getDb()
      .insert(schema.chatSessions)
      .values({
        id: "ses_rules",
        kind: "standalone",
        title: "Rules Test",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const r1 = upsertPermissionRule({
      scope: "global",
      toolPattern: "import_library_url",
      argPattern: "https://docs.python.org/*",
      decision: "allow",
    });
    const r2 = upsertPermissionRule({
      scope: "session",
      sessionId: "ses_rules",
      toolPattern: "sandbox_run_local_command",
      argPattern: "npx vitest*",
      decision: "allow",
    });
    // Upserting same key updates decision in place
    const r1Updated = upsertPermissionRule({
      scope: "global",
      toolPattern: "import_library_url",
      argPattern: "https://docs.python.org/*",
      decision: "ask",
    });
    expect(r1Updated.id).toBe(r1.id);
    expect(r1Updated.decision).toBe("ask");

    const active = resolveActivePermissionRules({ sessionId: "ses_rules" });
    expect(active.map((r) => r.id)).toContain(r1.id);
    expect(active.map((r) => r.id)).toContain(r2.id);

    expect(deletePermissionRule(r2.id)).toBe(true);
    expect(resolveActivePermissionRules({ sessionId: "ses_rules" }).map((r) => r.id)).not.toContain(
      r2.id
    );
  });
});

describe("Milestone 1: ask_user_question, Plan Review, Diff Preview & Offload Serialization", () => {
  it("pauses and resolves ask_user_question and submit_execution_plan checkpoints", async () => {
    const now = Date.now();
    const db = getDb();
    db.insert(schema.chatSessions)
      .values({
        id: "ses_pause",
        kind: "standalone",
        title: "Pause Test",
        settingsJson: JSON.stringify({ executionMode: "plan" }),
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(schema.chatMessages)
      .values({
        id: "msg_asst_1",
        sessionId: "ses_pause",
        role: "assistant",
        content: "",
        partsJson: JSON.stringify([]),
        createdAt: now,
      })
      .run();

    // Test ask_user_question tool
    let capturedPromptId = "";
    const qTool = buildAskUserQuestionTool({
      runId: "run_q1",
      locale: "en",
      onQuestionPaused: (prompt) => {
        capturedPromptId = prompt.id;
        db.update(schema.chatMessages)
          .set({
            partsJson: JSON.stringify([
              {
                type: "ask-question",
                id: prompt.id,
                runId: "run_q1",
                prompt,
                status: "pending",
              },
            ]),
          })
          .where(eq(schema.chatMessages.id, "msg_asst_1"))
          .run();
        saveRunCheckpoint({
          id: "run_q1",
          sessionId: "ses_pause",
          surface: "standalone",
          assistantMessageId: "msg_asst_1",
          status: "paused_for_question",
          pauseKind: "question",
          stepIndex: 2,
          serializedLoopState: {
            messages: [{ role: "user", content: "Build a chart" }],
            questionPrompt: prompt,
            executionMode: "plan",
          },
        });
      },
    });

    const qRes = await qTool.ask_user_question.execute!(
      {
        questions: [
          {
            id: "chart_type",
            question: "Which chart library?",
            options: ["Matplotlib", "Plotly"],
            recommendedIndex: 0,
            multiSelect: false,
            allowOther: true,
          },
        ],
      },
      { toolCallId: "tc_1", messages: [], context: {} }
    );
    expect((qRes as { pausedForQuestion?: boolean }).pausedForQuestion).toBe(true);

    const cpBefore = getRunCheckpoint("run_q1");
    expect(cpBefore?.status).toBe("paused_for_question");
    expect(canRunStatefulResume(cpBefore!)).toBe(true);

    const answered = resolveRunQuestionAnswer({
      runId: "run_q1",
      questionId: capturedPromptId,
      answers: { chart_type: ["Matplotlib"] },
    });
    expect(answered?.checkpoint.status).toBe("completed");
    expect(answered?.formattedAnswers).toContain("Matplotlib");

    // Test submit_execution_plan tool & mode upgrade on approval
    let capturedPlanId = "";
    const pTool = buildSubmitExecutionPlanTool({
      runId: "run_p1",
      locale: "en",
      onPlanSubmitted: (plan) => {
        capturedPlanId = plan.id;
        saveRunCheckpoint({
          id: "run_p1",
          sessionId: "ses_pause",
          surface: "standalone",
          assistantMessageId: "msg_asst_1",
          status: "paused_for_plan",
          pauseKind: "plan_review",
          stepIndex: 1,
          serializedLoopState: {
            messages: [{ role: "user", content: "Create study plan" }],
            planProposal: plan,
            executionMode: "plan",
          },
        });
      },
    });

    const pRes = await pTool.submit_execution_plan.execute!(
      {
        title: "Study Script Plan",
        steps: [{ title: "Write script" }, { title: "Run tests" }],
      },
      { toolCallId: "tc_2", messages: [], context: {} }
    );
    expect((pRes as { pausedForPlanReview?: boolean }).pausedForPlanReview).toBe(true);

    const approved = resolveRunPlanDecision({
      runId: "run_p1",
      planId: capturedPlanId,
      decision: "approve",
      nextMode: "autonomous",
    });
    expect(approved?.nextMode).toBe("autonomous");
    expect(approved?.checkpoint.status).toBe("completed");
  });

  it("builds rich diff previews and round-trips ToolOutputOffloadStore entries", () => {
    const cmdDiff = buildApprovalDiffPreview({
      toolName: "sandbox_run_local_command",
      input: { command: "npm test -- harness" },
      locale: "en",
    });
    expect(cmdDiff?.kind).toBe("command");
    expect(cmdDiff?.suggestedRule?.argPattern).toBe("npm test*");

    const httpDiff = buildApprovalDiffPreview({
      toolName: "import_library_url",
      input: { url: "https://docs.python.org/3/library/json.html" },
      locale: "en",
    });
    expect(httpDiff?.kind).toBe("http");
    expect(httpDiff?.suggestedRule?.argPattern).toBe("https://docs.python.org/*");

    const store1 = new ToolOutputOffloadStore({ thresholdChars: 2000 });
    const saved = store1.store("read_file", "A".repeat(4500));
    const exported = store1.exportEntries();
    const store2 = new ToolOutputOffloadStore({ thresholdChars: 2000 });
    store2.importEntries(exported);
    const slice = store2.readSlice(saved.offloadedId, 0, 500);
    expect(slice.ok).toBe(true);
    expect(slice.content?.length).toBe(500);
  });
});
