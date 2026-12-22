import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  getRunCheckpoint,
  listPendingApprovalsForSession,
  resolveRunApprovalDecision,
  saveRunCheckpoint,
} from "@/features/chat/server";
import { eq } from "drizzle-orm";

describe("Phase 3: SQLite Run Checkpoints & Pause/Resume Approval Policy", () => {
  let tmpDir: string;
  const prevDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-harness-p3-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) {
      delete process.env.PAGEWISE_DATA_DIR;
    } else {
      process.env.PAGEWISE_DATA_DIR = prevDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("persists paused_for_approval checkpoint across DB reset and resolves approve_always into session settings", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatSessions)
      .values({
        id: "sess_p3",
        kind: "standalone",
        title: "Harness Test",
        mode: "general",
        customSystemPrompt: "",
        settingsJson: "{}",
        rollingSummary: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    saveRunCheckpoint({
      id: "run_p3_1",
      sessionId: "sess_p3",
      surface: "standalone",
      assistantMessageId: "msg_a1",
      status: "paused_for_approval",
      stepIndex: 2,
      pendingApproval: {
        id: "apr_1",
        toolCallId: "tc_del",
        toolName: "propose_delete_note",
        label: "Delete note",
        riskLevel: "dangerous",
        args: { noteId: "n1" },
        stepIndex: 2,
      },
      checkpointPayload: { stepMessagesCount: 4 },
    });

    // Simulate server restart by resetting the singleton SQLite handle
    resetDbForTests();

    const loaded = getRunCheckpoint("run_p3_1");
    expect(loaded).not.toBeNull();
    expect(loaded?.status).toBe("paused_for_approval");
    expect(loaded?.pendingApproval?.toolName).toBe("propose_delete_note");
    expect(listPendingApprovalsForSession("sess_p3")).toHaveLength(1);

    const resolved = resolveRunApprovalDecision({
      runId: "run_p3_1",
      decision: "approve_always",
    });
    expect(resolved).not.toBeNull();
    expect(resolved?.checkpoint.status).toBe("completed");
    expect(resolved?.policy?.alwaysAllowTools).toContain("propose_delete_note");
    expect(listPendingApprovalsForSession("sess_p3")).toHaveLength(0);

    // Verify alwaysAllowTools was persisted into chat_sessions.settings_json
    const updatedSession = getDb()
      .select({ settingsJson: schema.chatSessions.settingsJson })
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, "sess_p3"))
      .get();
    expect(JSON.parse(updatedSession?.settingsJson || "{}").alwaysAllowTools).toContain(
      "propose_delete_note"
    );
  });

  it("handles reject decision with reason cleanly and prevents double-resolution", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatSessions)
      .values({
        id: "sess_p3_rej",
        kind: "standalone",
        title: "Reject Test",
        mode: "general",
        customSystemPrompt: "",
        settingsJson: "{}",
        rollingSummary: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    saveRunCheckpoint({
      id: "run_p3_rej",
      sessionId: "sess_p3_rej",
      surface: "reader",
      assistantMessageId: "msg_a2",
      status: "paused_for_approval",
      stepIndex: 1,
      pendingApproval: {
        id: "apr_2",
        toolCallId: "tc_js",
        toolName: "run_workspace_js",
        label: "Run JS",
        riskLevel: "review",
        stepIndex: 1,
      },
    });

    db.insert(schema.chatMessages).values({
      id: "msg_a2",
      sessionId: "sess_p3_rej",
      role: "assistant",
      content: "",
      partsJson: JSON.stringify([
        { type: "approval-prompt", id: "apr_2", runId: "run_p3_rej", status: "pending" },
        { type: "approval-prompt", id: "other", runId: "other", status: "pending" },
      ]),
      createdAt: now,
    }).run();
    expect(resolveRunApprovalDecision({
      runId: "run_p3_rej", approvalId: "other", decision: "approve_always",
    })).toBeNull();
    const rejected = resolveRunApprovalDecision({
      approvalId: "apr_2",
      runId: "run_p3_rej",
      decision: "reject",
      reason: "Skip code execution",
    });
    expect(rejected?.checkpoint.status).toBe("aborted");
    expect(rejected?.checkpoint.checkpointPayload.lastDecisionReason).toBe(
      "Skip code execution"
    );

    const saved = db.select().from(schema.chatMessages).where(eq(schema.chatMessages.id, "msg_a2")).get();
    expect(JSON.parse(saved!.partsJson)).toMatchObject([{ status: "rejected" }, { status: "pending" }]);

    // Double-resolution returns null
    expect(
      resolveRunApprovalDecision({
        runId: "run_p3_rej",
        decision: "approve",
      })
    ).toBeNull();
  });
});
