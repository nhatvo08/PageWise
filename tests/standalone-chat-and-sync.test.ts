import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  AI_PARAM_LIMITS,
  aiProviderOptionsPatchSchema,
  aiProviderOptionsSchema,
} from "@/lib/ai/provider-options";
import {
  createChatAssistant,
  createChatProject,
  createStandaloneSession,
  deleteChatAssistant,
  deleteChatProject,
  deleteStandaloneSession,
  getStandaloneSessionMessages,
  getSyncedChatDefaults,
  listChatAssistants,
  listChatProjects,
  listStandaloneSessions,
  prepareCompareTurn,
  searchWorkspaceRefs,
  updateChatProject,
  updateStandaloneSession,
} from "@/features/standalone-chat/server";

describe("Standalone AI Chat Studio & Settings Sync", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-standalone-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    resetDbForTests();
    if (origDataDir === undefined) {
      delete process.env.PAGEWISE_DATA_DIR;
    } else {
      process.env.PAGEWISE_DATA_DIR = origDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("aligns AI_PARAM_LIMITS across provider option schemas up to 2,000,000", () => {
    expect(AI_PARAM_LIMITS.MAX_MAX_TOKENS).toBe(2_000_000);
    expect(AI_PARAM_LIMITS.MAX_THINKING_BUDGET).toBe(2_000_000);

    const full = aiProviderOptionsSchema.parse({ thinkingBudget: 2_000_000 });
    expect(full.thinkingBudget).toBe(2_000_000);

    const patch = aiProviderOptionsPatchSchema.parse({
      thinkingBudget: 131_072,
      reasoningEffort: "minimal",
    });
    expect(patch.thinkingBudget).toBe(131_072);
    expect(patch.reasoningEffort).toBe("minimal");
  });

  it("inherits synced app_settings defaults when creating a standalone session", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.appSettings)
      .values([
        { key: "chatDefaultWebSearch", value: "true", updatedAt: now },
        { key: "chatDefaultWorkspaceTools", value: "true", updatedAt: now },
        { key: "chatDefaultAssistantId", value: "coder", updatedAt: now },
        { key: "chatGlobalSystemPrompt", value: "Be concise.", updatedAt: now },
      ])
      .run();

    const defaults = getSyncedChatDefaults();
    expect(defaults.chatDefaultWebSearch).toBe(true);
    expect(defaults.chatDefaultWorkspaceTools).toBe(true);
    expect(defaults.chatGlobalSystemPrompt).toBe("Be concise.");

    const session = createStandaloneSession({ locale: "en" });
    expect(session.kind).toBe("standalone");
    expect(session.documentId).toBeNull();
    expect(session.assistantId).toBe("coder");
    expect(session.settings.webSearch).toBe(true);
    expect(session.settings.workspaceTools).toBe(true);
  });

  it("separates standalone and document sessions and supports search, pin, and projects", () => {
    const db = getDb();
    const now = Date.now();
    // Seed a document + document chat session
    db.insert(schema.documents)
      .values({
        id: "doc_1",
        title: "Clean Architecture",
        author: "Robert Martin",
        fileType: "pdf",
        fileName: "doc_1.pdf",
        filePath: "doc_1.pdf",
        totalUnits: 10,
        lastOpenedAt: now,
        createdAt: now,
      })
      .run();
    db.insert(schema.chatSessions)
      .values({
        id: "doc_chat_1",
        documentId: "doc_1",
        kind: "document",
        title: "Book Discussion",
        mode: "standard",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const project = createChatProject({
      name: "Backend Rewrite",
      description: "API design",
      icon: "folder",
      color: "#6366f1",
      systemPrompt: "Always use TypeScript strict mode.",
      pinnedRefs: [],
      defaultProviderId: null,
    });
    expect(listChatProjects()).toHaveLength(1);

    const s1 = createStandaloneSession({
      title: "Architecture Brainstorm",
      projectId: project.id,
      locale: "en",
    });
    const s2 = createStandaloneSession({
      title: "Travel Ideas",
      locale: "en",
    });

    updateStandaloneSession({ sessionId: s2.id, isPinned: true });
    const standaloneList = listStandaloneSessions({ scope: "standalone" });
    expect(standaloneList.map((s) => s.id)).toEqual([s2.id, s1.id]);

    const projectFiltered = listStandaloneSessions({
      scope: "standalone",
      projectId: project.id,
    });
    expect(projectFiltered.map((s) => s.id)).toEqual([s1.id]);

    const docSessions = listStandaloneSessions({ scope: "document" });
    expect(docSessions.map((s) => s.id)).toEqual(["doc_chat_1"]);
    expect(docSessions[0].documentTitle).toBe("Clean Architecture");

    const searched = listStandaloneSessions({
      scope: "standalone",
      search: "Brainstorm",
    });
    expect(searched.map((s) => s.id)).toEqual([s1.id]);

    updateChatProject({ id: project.id, name: "Backend v2" });
    expect(listChatProjects()[0].name).toBe("Backend v2");

    deleteChatProject(project.id);
    expect(listChatProjects()).toHaveLength(0);

    deleteStandaloneSession(s1.id);
    expect(listStandaloneSessions({ scope: "standalone" })).toHaveLength(1);
  });

  it("supports Compare Mode turns, sibling hydration, and selecting a winner branch", () => {
    const db = getDb();
    const session = createStandaloneSession({ title: "New chat", locale: "en" });

    const prep = prepareCompareTurn({
      sessionId: session.id,
      message: "Compare Rust vs Go for CLI tools",
      locale: "en",
    });
    expect(prep.userMessageId).toBeTruthy();
    expect(prep.compareGroupId).toBeTruthy();
    expect(prep.sessionTitle).toContain("Compare Rust vs Go");

    const now = Date.now();
    db.insert(schema.chatMessages)
      .values([
        {
          id: "msg_a",
          sessionId: session.id,
          role: "assistant",
          content: "Answer from Model A",
          citationsJson: "[]",
          partsJson: "[]",
          metaJson: JSON.stringify({
            compareGroupId: prep.compareGroupId,
            compareSlot: "A",
            model: "gemini-2.5-pro",
          }),
          attachmentsJson: "[]",
          parentMessageId: prep.userMessageId,
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: now,
        },
        {
          id: "msg_b",
          sessionId: session.id,
          role: "assistant",
          content: "Answer from Model B",
          citationsJson: "[]",
          partsJson: "[]",
          metaJson: JSON.stringify({
            compareGroupId: prep.compareGroupId,
            compareSlot: "B",
            model: "claude-sonnet-4",
          }),
          attachmentsJson: "[]",
          parentMessageId: prep.userMessageId,
          branchIndex: 1,
          isActiveBranch: 0,
          createdAt: now + 1,
        },
      ])
      .run();

    const initialMsgs = getStandaloneSessionMessages(session.id);
    expect(initialMsgs).toHaveLength(2);
    expect(initialMsgs[1].id).toBe("msg_a");
    expect(initialMsgs[1].compareSiblings).toHaveLength(2);

    // Pick Model B as winner
    const switched = updateStandaloneSession({
      sessionId: session.id,
      activeBranchMessageId: "msg_b",
    });
    expect(switched.messages?.[1].id).toBe("msg_b");
    expect(switched.messages?.[1].compareSiblings).toHaveLength(2);
  });

  it("supports custom assistants CRUD and @mention workspace ref search", () => {
    const db = getDb();
    const now = Date.now();

    const created = createChatAssistant({
      name: "SQL Optimizer",
      description: "Tunes SQLite queries",
      icon: "code",
      systemPrompt: "Optimize SQL queries.",
      defaultProviderId: null,
      defaultRuntime: { workspaceTools: true },
      starterPrompts: ["Analyze this EXPLAIN QUERY PLAN"],
    });
    const allAssts = listChatAssistants("en");
    expect(allAssts.some((a) => a.id === "general" && a.isBuiltIn)).toBe(true);
    expect(allAssts.some((a) => a.id === created.id && !a.isBuiltIn)).toBe(true);

    deleteChatAssistant(created.id);
    expect(listChatAssistants("en").some((a) => a.id === created.id)).toBe(false);

    db.insert(schema.notes)
      .values({
        id: "note_1",
        documentId: null,
        title: "Distributed Systems Notes",
        content: "Raft consensus and Paxos",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const refs = searchWorkspaceRefs("Distributed");
    expect(refs.some((r) => r.kind === "note" && r.id === "note_1")).toBe(true);
  });
});
