import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { evaluateToolPermission, resolveToolRiskLevel } from "@/core";
import {
  listSandboxFiles,
  readSandboxFileText,
  writeSandboxFileBuffer,
} from "@/features/sandbox/server";
import {
  applySubagentDiffsToSession,
  buildIsolatedSandboxCoderTools,
  cloneSessionSandboxForSubagent,
  computeSubagentSandboxDiffs,
  createSubagentRun,
  updateSubagentRun,
  buildStatefulSubagentTools,
  deleteCustomSubagent,
  discardSubagentDiffs,
  getCustomSubagentBySlug,
  getSubagentRun,
  listSubagentRunsForSession,
  upsertCustomSubagent,
} from "@/features/chat/server";

let tmpDir: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-m3-subagents-"));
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

describe("Milestone 3: Isolated Sandbox Coder Subagent & Diff Merge", () => {
  it("isolates coder mutations from parent sandbox, blocks path traversal, and merges approved diffs safely", async () => {
    const now = Date.now();
    const sessionId = "ses_sub_iso";
    getDb()
      .insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Subagent Isolation",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const scope = { sessionId, projectId: null };
    writeSandboxFileBuffer({
      scope,
      relativePath: "main.py",
      buffer: Buffer.from("print('parent v1')\n", "utf8"),
    });
    writeSandboxFileBuffer({
      scope,
      relativePath: "old.txt",
      buffer: Buffer.from("to be deleted\n", "utf8"),
    });

    const branchId = "sub_coder_1";
    const cloned = cloneSessionSandboxForSubagent({ scope, branchId });
    expect(cloned.clonedCount).toBe(2);

    const run = createSubagentRun({
      id: branchId,
      parentSessionId: sessionId,
      agentType: "coder",
      role: "Sandbox Coder",
      mode: "sync",
      initialTask: "Update main.py, add helper.py, delete old.txt",
      sandboxBranchId: branchId,
    });
    expect(run.sandboxBranchId).toBe(branchId);

    const coderTools = buildIsolatedSandboxCoderTools({ branchId, locale: "en" });
    await coderTools.subagent_sandbox_write.execute!(
      { relativePath: "main.py", content: "print('subagent v2')\n" },
      { toolCallId: "c1", messages: [], context: {} }
    );
    await coderTools.subagent_sandbox_write.execute!(
      { relativePath: "helper.py", content: "def add(a, b): return a + b\n" },
      { toolCallId: "c2", messages: [], context: {} }
    );
    await coderTools.subagent_sandbox_delete.execute!(
      { relativePath: "old.txt" },
      { toolCallId: "c3", messages: [], context: {} }
    );

    // Path traversal must be rejected
    await expect(
      coderTools.subagent_sandbox_write.execute!(
        { relativePath: "../../escape.txt", content: "pwned" },
        { toolCallId: "c4", messages: [], context: {} }
      )
    ).rejects.toThrow();

    // Parent sandbox MUST remain 100% untouched before diff approval
    expect(readSandboxFileText(scope, "main.py").content).toBe("print('parent v1')\n");
    expect(listSandboxFiles(scope).map((f) => f.relativePath).sort()).toEqual([
      "main.py",
      "old.txt",
    ]);

    // Compute diffs
    const diffs = computeSubagentSandboxDiffs({ scope, branchId });
    expect(diffs.map((d) => `${d.status}:${d.relativePath}`).sort()).toEqual([
      "added:helper.py",
      "deleted:old.txt",
      "modified:main.py",
    ]);

    // Risk gate check for apply_subagent_diff
    expect(resolveToolRiskLevel("apply_subagent_diff")).toBe("review");
    expect(
      evaluateToolPermission("apply_subagent_diff", { executionMode: "guided" }).decision
    ).toBe("ask");

    // Apply diffs explicitly
    const mergeRes = applySubagentDiffsToSession({
      subagentId: branchId,
      sessionId,
      projectId: null,
    });
    expect(mergeRes.ok).toBe(true);
    expect(mergeRes.appliedPaths.sort()).toEqual(["helper.py", "main.py", "old.txt"]);

    // Parent sandbox now has updated main.py + helper.py and old.txt removed
    expect(readSandboxFileText(scope, "main.py").content).toBe("print('subagent v2')\n");
    expect(listSandboxFiles(scope).map((f) => f.relativePath).sort()).toEqual([
      "helper.py",
      "main.py",
    ]);
    expect(getSubagentRun(branchId)?.diffStatus).toBe("applied");
  });

  it("manages persisted subagent runs, diff discard, and custom subagent presets", async () => {
    const now = Date.now();
    const sessionId = "ses_sub_crud";
    getDb()
      .insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Subagent CRUD",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const run = createSubagentRun({
      parentSessionId: sessionId,
      agentType: "verifier",
      role: "Strict Critic",
      mode: "background",
      initialTask: "Verify all edge cases",
    });
    expect(listSubagentRunsForSession(sessionId).map((r) => r.id)).toContain(run.id);
    updateSubagentRun(run.id, { summary: "Checked", status: "done" });
    const list = (scope: string) => {
      const tools = buildStatefulSubagentTools({
        model: "test/unused", sessionId: scope, availableTools: {}, locale: "en",
      });
      return tools.list_subagents.execute!({}, { toolCallId: "list", messages: [], context: {} });
    };
    expect(await list(sessionId)).toMatchObject({
      subagents: [{ subagentId: run.id, summary: "Checked", status: "done" }],
    });
    expect(await list("other-session")).toEqual({ ok: true, subagents: [] });
    expect(discardSubagentDiffs(run.id)).toBe(true);
    expect(getSubagentRun(run.id)?.diffStatus).toBe("discarded");

    const preset = upsertCustomSubagent({
      slug: "sql-analyst",
      name: "SQL Analyst",
      description: "Queries CSV/SQLite datasets",
      systemPrompt: "Inspect schemas and write clean SQL queries.",
      allowSandboxWrite: false,
      maxSteps: 6,
    });
    expect(getCustomSubagentBySlug("sql-analyst")?.id).toBe(preset.id);
    expect(deleteCustomSubagent(preset.id)).toBe(true);
    expect(getCustomSubagentBySlug("sql-analyst")).toBeNull();
  });
});
