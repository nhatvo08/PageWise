import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  DEFAULT_CHAT_APPEARANCE,
  DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
  getChatAccentCssVars,
  getChatWidthClass,
  normalizeSlashCommandTrigger,
  parseAppSettingsRecord,
} from "@/features/settings";
import {
  matchStandaloneSlashCommand,
  resolveEffectiveSlashCommands,
} from "@/features/standalone-chat";
import {
  buildStandaloneSystemPrompt,
  buildWorkspaceAgentTools,
  bulkDeleteStandaloneSessions,
  createStandaloneSession,
  exportAllStandaloneSessions,
  getStandaloneChatStats,
  getSyncedChatDefaults,
  listStandaloneSessions,
  updateStandaloneSession,
} from "@/features/standalone-chat/server";

describe("Standalone Chat Settings Hub (Antigravity-style)", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-chat-settings-"));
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

  it("parses new standalone chat settings safely and clamps invalid values", () => {
    const parsed = parseAppSettingsRecord({
      chatDefaultReasoningEffort: "high",
      chatSendKey: "ctrl_enter",
      chatAutoOpenArtifacts: "true",
      chatMessageDensity: "compact",
      chatTtsRate: "5.5",
      chatAutoReadReplies: "true",
      chatWorkspaceToolPermissions: JSON.stringify({
        library: true,
        notes: false,
        courses: true,
        proposeWrites: false,
      }),
      chatCustomRules: JSON.stringify([
        { id: "r1", title: "Concise", content: "Keep answers brief", enabled: true },
        { id: "r2", title: "Disabled", content: "Ignored", enabled: false },
      ]),
      chatCustomSlashCommands: JSON.stringify([
        {
          id: "c1",
          command: "Review!!",
          label: "Code Review",
          description: "Check bugs",
          promptTemplate: "Review this:\n{{input}}",
          runtimePatch: { codeExecution: true },
        },
      ]),
      chatDisabledSlashCommands: JSON.stringify(["compare", "note"]),
    });

    expect(parsed.chatDefaultReasoningEffort).toBe("high");
    expect(parsed.chatSendKey).toBe("ctrl_enter");
    expect(parsed.chatAutoOpenArtifacts).toBe(true);
    expect(parsed.chatMessageDensity).toBe("compact");
    expect(parsed.chatTtsRate).toBe(2.0);
    expect(parsed.chatAutoReadReplies).toBe(true);
    expect(parsed.chatWorkspaceToolPermissions).toEqual({
      library: true,
      notes: false,
      courses: true,
      proposeWrites: false,
    });
    expect(parsed.chatCustomRules).toHaveLength(2);
    expect(parsed.chatCustomSlashCommands[0]?.command).toBe("/review");
    expect(parsed.chatDisabledSlashCommands).toEqual(["compare", "note"]);

    // Malformed JSON falls back cleanly
    const fallback = parseAppSettingsRecord({
      chatTtsRate: "0.1",
      chatSendKey: "invalid",
      chatWorkspaceToolPermissions: "{bad json",
      chatCustomRules: "not-json",
      chatCustomSlashCommands: "{",
      chatDisabledSlashCommands: "nope",
    });
    expect(fallback.chatTtsRate).toBe(0.75);
    expect(fallback.chatSendKey).toBe("enter");
    expect(fallback.chatWorkspaceToolPermissions).toEqual(
      DEFAULT_WORKSPACE_TOOL_PERMISSIONS
    );
    expect(fallback.chatCustomRules).toEqual([]);
    expect(fallback.chatCustomSlashCommands).toEqual([]);
    expect(fallback.chatDisabledSlashCommands).toEqual([]);
  });

  it("normalizes custom slash triggers and expands {{input}} templates", () => {
    expect(normalizeSlashCommandTrigger("  /My_Cmd!  ")).toBe("/my_cmd");
    expect(normalizeSlashCommandTrigger("///")).toBe("");

    const effective = resolveEffectiveSlashCommands(
      [
        {
          id: "custom-1",
          command: "/review",
          label: "Code Review",
          description: "Review snippet",
          promptTemplate: "Please audit:\n{{input}}\nList edge cases.",
          runtimePatch: { workspaceTools: true },
        },
      ],
      ["compare", "web"]
    );

    expect(effective.some((c) => c.id === "compare")).toBe(false);
    expect(effective.some((c) => c.id === "web")).toBe(false);

    const matched = matchStandaloneSlashCommand("/review const x = 1;", effective);
    expect(matched).not.toBeNull();
    expect(matched?.cmd.runtimePatch).toEqual({ workspaceTools: true });
    expect(matched?.cmd.buildPrompt(matched.arg, "en")).toBe(
      "Please audit:\nconst x = 1;\nList edge cases."
    );
  });

  it("injects active Custom Rules and respects granular Workspace Tool permissions", () => {
    const prompt = buildStandaloneSystemPrompt({
      locale: "en",
      globalSystemPrompt: "Be helpful.",
      activeRules: [
        { title: "Concise", content: "Use bullet points." },
        { title: "Empty", content: "   " },
      ],
      workspaceToolsEnabled: true,
      workspaceToolPermissions: {
        library: true,
        notes: false,
        courses: false,
        proposeWrites: false,
      },
    });

    expect(prompt).toContain("ACTIVE CUSTOM RULES");
    expect(prompt).toContain("[Concise] Use bullet points.");
    expect(prompt).not.toContain("[Empty]");
    expect(prompt).toContain("search_library_documents");
    expect(prompt).not.toContain("search_user_notes");
    expect(prompt).not.toContain("propose_create_note");

    const tools = buildWorkspaceAgentTools({
      locale: "en",
      permissions: {
        library: true,
        notes: false,
        courses: true,
        proposeWrites: false,
      },
    });
    const toolNames = Object.keys(tools).sort();
    expect(toolNames).toEqual([
      "get_flashcard_stats",
      "get_study_progress_and_mastery",
      "inspect_course_details",
      "inspect_document_details",
      "list_courses",
      "list_quizzes_and_attempts",
      "read_course_studio_item",
      "read_document_excerpt",
      "read_document_summaries",
      "search_course_studio_items",
      "search_flashcards",
      "search_library_documents",
      "search_other_document_exact",
    ]);
    expect(toolNames.some((n) => n.startsWith("propose_"))).toBe(false);
    expect(toolNames.some((n) => n.includes("note"))).toBe(false);
  });

  it("syncs new defaults from app_settings and supports bulk stats, export, and scoped cleanup", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.appSettings)
      .values([
        { key: "chatDefaultReasoningEffort", value: "medium", updatedAt: now },
        {
          key: "chatCustomRules",
          value: JSON.stringify([
            { id: "r1", title: "Strict", content: "No fluff", enabled: true },
          ]),
          updatedAt: now,
        },
      ])
      .run();

    const defaults = getSyncedChatDefaults();
    expect(defaults.chatDefaultReasoningEffort).toBe("medium");
    expect(defaults.chatCustomRules).toHaveLength(1);

    // Create 2 standalone sessions (1 pinned, 1 unpinned) + 1 document session
    const sPinned = createStandaloneSession({ title: "Pinned Chat", locale: "en" });
    updateStandaloneSession({ sessionId: sPinned.id, isPinned: true });
    expect(sPinned.settings.reasoningEffort).toBe("medium");

    const sUnpinned = createStandaloneSession({ title: "Temp Chat", locale: "en" });

    db.insert(schema.chatMessages)
      .values([
        {
          id: "msg-1",
          sessionId: sPinned.id,
          role: "user",
          content: "Hello pinned",
          citationsJson: "[]",
          partsJson: "[]",
          metaJson: "{}",
          attachmentsJson: "[]",
          createdAt: now,
        },
        {
          id: "msg-2",
          sessionId: sUnpinned.id,
          role: "user",
          content: "Hello temp",
          citationsJson: "[]",
          partsJson: "[]",
          metaJson: "{}",
          attachmentsJson: "[]",
          createdAt: now + 1,
        },
      ])
      .run();

    // Document session must never be touched by standalone cleanup
    db.insert(schema.chatSessions)
      .values({
        id: "doc-session-1",
        documentId: null,
        kind: "document",
        title: "Doc Session",
        mode: "standard",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const stats = getStandaloneChatStats();
    expect(stats.totalSessions).toBe(2);
    expect(stats.pinnedSessions).toBe(1);
    expect(stats.totalMessages).toBe(2);

    const exported = exportAllStandaloneSessions();
    expect(exported).toHaveLength(2);
    expect(exported.find((s) => s.id === sPinned.id)?.messages[0]?.content).toBe(
      "Hello pinned"
    );

    // Delete unpinned only
    const res1 = bulkDeleteStandaloneSessions("unpinned");
    expect(res1.deletedCount).toBe(1);
    expect(listStandaloneSessions({ scope: "standalone" }).map((s) => s.id)).toEqual([
      sPinned.id,
    ]);
    expect(listStandaloneSessions({ scope: "document" })).toHaveLength(1);

    // Delete all standalone
    const res2 = bulkDeleteStandaloneSessions("all");
    expect(res2.deletedCount).toBe(1);
    expect(listStandaloneSessions({ scope: "standalone" })).toHaveLength(0);
    // Document session remains untouched
    expect(listStandaloneSessions({ scope: "document" })).toHaveLength(1);
  });

  it("parses chatAppearance settings, clamps ranges, and resolves scoped CSS helpers", () => {
    const parsed = parseAppSettingsRecord({
      chatAppearance: JSON.stringify({
        messageStyle: "flat",
        accentPreset: "indigo",
        fontFamily: "serif",
        fontSize: 24,
        lineHeight: 1.1,
        contentWidth: "wide",
        showAvatars: false,
        showModelBadge: false,
        showTokenUsage: false,
        expandThinkingByDefault: true,
      }),
    });

    expect(parsed.chatAppearance).toEqual({
      messageStyle: "flat",
      accentPreset: "indigo",
      fontFamily: "serif",
      fontSize: 18,
      lineHeight: 1.4,
      contentWidth: "wide",
      showAvatars: false,
      showModelBadge: false,
      showTokenUsage: false,
      expandThinkingByDefault: true,
    });

    const malformed = parseAppSettingsRecord({ chatAppearance: "{bad" });
    expect(malformed.chatAppearance).toEqual(DEFAULT_CHAT_APPEARANCE);

    expect(getChatAccentCssVars("default", "light")).toBeUndefined();
    expect(getChatAccentCssVars("emerald", "dark")?.["--accent"]).toBe("#34d399");
    expect(getChatWidthClass("narrow")).toBe("max-w-2xl");
    expect(getChatWidthClass("full")).toBe("max-w-6xl");
  });
});
