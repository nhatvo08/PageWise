import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ModelMessage } from "ai";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildPromptCacheEnvelope,
  buildStructuredMidRunCompaction,
  deleteInstructionRule,
  deleteMemoryEntry,
  extractAutoMemoriesFromTurn,
  inspectSessionContext,
  microCompactToolMessages,
  resolveActiveMemories,
  resolveHierarchicalRules,
  ToolOutputOffloadStore,
  upsertInstructionRule,
  upsertMemoryEntry,
  validateToolCallResultPairing,
} from "@/features/chat/server";

let tmpDir: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-m2-context-"));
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

function makeToolTurn(idx: number, payloadSize: number): ModelMessage[] {
  const callId = `tc_${idx}`;
  return [
    {
      role: "assistant",
      content: [
        {
          type: "tool-call",
          toolCallId: callId,
          toolName: "read_document_excerpt",
          input: { page: idx },
        },
      ],
    } as unknown as ModelMessage,
    {
      role: "tool",
      content: [
        {
          type: "tool-result",
          toolCallId: callId,
          toolName: "read_document_excerpt",
          output: { type: "text", value: `PAGE_${idx}_DATA:` + "X".repeat(payloadSize) },
        },
      ],
    } as unknown as ModelMessage,
  ];
}

describe("Milestone 2: Prompt-Cache Prefix & 3-Tier Tool-Pair-Safe Compaction", () => {
  it("preserves identical staticPrefixHash when only dynamic suffix changes", () => {
    const env1 = buildPromptCacheEnvelope({
      staticBlocks: ["Core system instructions ".repeat(60), "Global rule A"],
      dynamicBlocks: ["Time: 10:00", "Active file: a.py"],
      providerType: "anthropic",
    });
    const env2 = buildPromptCacheEnvelope({
      staticBlocks: ["Core system instructions ".repeat(60), "Global rule A"],
      dynamicBlocks: ["Time: 10:05", "Active file: b.py", "Step 4 context"],
      providerType: "anthropic",
    });

    expect(env1.staticPrefixHash).toBe(env2.staticPrefixHash);
    expect(env1.providerCacheHints?.anthropic).toEqual({
      cacheControl: { type: "ephemeral" },
    });
  });

  it("micro-compacts old bulky tool results while keeping recent 4 verbatim and valid pairs", () => {
    const messages: ModelMessage[] = [
      { role: "user", content: "Analyze all 6 pages." },
      ...makeToolTurn(1, 3000),
      ...makeToolTurn(2, 3000),
      ...makeToolTurn(3, 3000),
      ...makeToolTurn(4, 3000),
      ...makeToolTurn(5, 3000),
      ...makeToolTurn(6, 3000),
    ];

    const offload = new ToolOutputOffloadStore();
    const res = microCompactToolMessages({
      messages,
      keepRecentToolMessages: 4,
      minCharsToCompact: 1000,
      offloadStore: offload,
    });

    expect(res.compactedToolResults).toBe(2);
    expect(res.charsSaved).toBeGreaterThan(4000);
    expect(offload.size).toBe(2);

    const validation = validateToolCallResultPairing(res.messages);
    expect(validation.valid).toBe(true);
    expect(validation.orphanedToolResults).toEqual([]);
    expect(validation.danglingToolCalls).toEqual([]);
  });

  it("performs structured mid-run compaction without breaking tool-call/result boundaries", () => {
    const messages: ModelMessage[] = [
      { role: "user", content: "Build SQL schema and verify" },
      ...makeToolTurn(1, 500),
      ...makeToolTurn(2, 500),
      ...makeToolTurn(3, 500),
      ...makeToolTurn(4, 500),
      ...makeToolTurn(5, 500),
    ];

    const res = buildStructuredMidRunCompaction({
      messages,
      locale: "en",
      focus: "SQL schema constraints",
      keepTailMessages: 5,
    });

    expect(res.didCompact).toBe(true);
    expect(res.compactedSummary).toContain("<compacted_state>");
    expect(res.compactedSummary).toContain("SQL schema constraints");
    const validation = validateToolCallResultPairing(res.messages);
    expect(validation.valid).toBe(true);
  });
});

describe("Milestone 2: Hierarchical Rules, Auto-Memory & Context Inspector", () => {
  it("resolves hierarchical rules in strict Global -> Project -> Session order", () => {
    const now = Date.now();
    const db = getDb();
    db.insert(schema.chatProjects)
      .values({ id: "prj_1", name: "Alpha", createdAt: now, updatedAt: now })
      .run();
    db.insert(schema.chatSessions)
      .values({
        id: "ses_ctx",
        kind: "standalone",
        projectId: "prj_1",
        title: "Context Test",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const rSession = upsertInstructionRule({
      scope: "session",
      sessionId: "ses_ctx",
      title: "Session Rule",
      contentMarkdown: "Keep replies concise.",
      priority: 10,
    });
    const rProject = upsertInstructionRule({
      scope: "project",
      projectId: "prj_1",
      title: "Project Rule",
      contentMarkdown: "Use Drizzle ORM.",
      priority: 20,
    });
    const rGlobal = upsertInstructionRule({
      scope: "global",
      title: "Global Rule",
      contentMarkdown: "Always verify tests.",
      priority: 50,
    });

    const resolved = resolveHierarchicalRules({
      projectId: "prj_1",
      sessionId: "ses_ctx",
    });
    expect(resolved.map((r) => r.id)).toEqual([rGlobal.id, rProject.id, rSession.id]);

    expect(deleteInstructionRule(rSession.id)).toBe(true);
    expect(resolveHierarchicalRules({ projectId: "prj_1", sessionId: "ses_ctx" }).length).toBe(2);
  });

  it("extracts, deduplicates, pins memories and builds a complete ContextInspectionReport", () => {
    const now = Date.now();
    const db = getDb();
    db.insert(schema.chatSessions)
      .values({
        id: "ses_mem",
        kind: "standalone",
        title: "Memory Test",
        rollingSummary: "Goal: ship Milestone 2.",
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(schema.chatMessages)
      .values({
        id: "msg_1",
        sessionId: "ses_mem",
        role: "user",
        content: "Please always prefer TypeScript strict mode and Drizzle migrations.",
        createdAt: now,
      })
      .run();

    const extracted1 = extractAutoMemoriesFromTurn({
      userText: "Please always prefer TypeScript strict mode and Drizzle migrations.",
      sessionId: "ses_mem",
      messageId: "msg_1",
    });
    expect(extracted1.length).toBe(1);
    expect(extracted1[0].provenance).toBe("auto_extracted");
    expect(extracted1[0].category).toBe("preference");

    // Deduplicate identical memory
    const extracted2 = extractAutoMemoriesFromTurn({
      userText: "Please always prefer TypeScript strict mode and Drizzle migrations.",
      sessionId: "ses_mem",
      messageId: "msg_1",
    });
    expect(extracted2[0].id).toBe(extracted1[0].id);

    const pinned = upsertMemoryEntry({
      scope: "global",
      category: "decision",
      content: "Use SQLite + Drizzle ORM",
      pinned: true,
    });
    const active = resolveActiveMemories({});
    expect(active[0].id).toBe(pinned.id);

    const report = inspectSessionContext({ sessionId: "ses_mem", locale: "en" });
    expect(report).not.toBeNull();
    expect(report!.loadedMemoriesCount).toBe(2);
    expect(report!.compacted).toBe(true);
    expect(report!.staticPrefixHash).toHaveLength(12);
    expect(report!.buckets.length).toBe(7);

    expect(deleteMemoryEntry(pinned.id)).toBe(true);
  });
});
