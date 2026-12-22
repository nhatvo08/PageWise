import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  fuzzyMatchesQuery,
  isSettingModified,
  resolveLayeredValue,
  searchSettingsDefinitions,
  settingsRegistry,
  tierMatchesFilter,
} from "@/core";
import "@/features/settings";
import {
  applySettingsJson,
  applySettingsProfile,
  createSettingsProfile,
  deleteScopeOverride,
  deleteSettingsProfile,
  getRawGlobalSettingsMap,
  isSecretSettingKey,
  listSettingsProfiles,
  resetGlobalSettingsKeys,
  resolveAllSettings,
  resolveSetting,
  stripSecretsFromSettings,
  updateSettingsProfile,
  upsertScopeOverride,
} from "@/features/settings/server";

describe("Settings Hub Phase 1 — Core Registry, Resolver, Profiles & Overrides", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    resetDbForTests();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-settings-hub-"));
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

  it("registers built-in settings definitions and supports Vietnamese/English fuzzy search", () => {
    expect(settingsRegistry.size()).toBeGreaterThanOrEqual(20);
    expect(fuzzyMatchesQuery("Lịch ôn tập FSRS", "lich on fsrs")).toBe(true);
    expect(fuzzyMatchesQuery("Tốc độ đọc TTS", "toc do tts")).toBe(true);

    const found = searchSettingsDefinitions("leech");
    expect(found.some((d) => d.id === "fsrsLeechThreshold")).toBe(true);

    const basicOnly = searchSettingsDefinitions("", { tier: "basic" });
    expect(basicOnly.every((d) => d.tier === "basic")).toBe(true);
    expect(tierMatchesFilter("expert", "basic")).toBe(false);
    expect(tierMatchesFilter("basic", "advanced")).toBe(true);
    expect(tierMatchesFilter("expert", "expert")).toBe(true);
  });

  it("detects modified values accurately across scalar and JSON settings", () => {
    const numDef = settingsRegistry.require("fsrsDailyNewLimit");
    expect(isSettingModified(numDef, 20)).toBe(false);
    expect(isSettingModified(numDef, "20")).toBe(false);
    expect(isSettingModified(numDef, 45)).toBe(true);

    const boolDef = settingsRegistry.require("fsrsBurySiblings");
    expect(isSettingModified(boolDef, true)).toBe(false);
    expect(isSettingModified(boolDef, "false")).toBe(true);

    const jsonDef = settingsRegistry.require("chatWorkspaceToolPermissions");
    expect(
      isSettingModified(jsonDef, {
        proposeWrites: true,
        courses: true,
        notes: true,
        library: true,
      })
    ).toBe(false);
    expect(
      isSettingModified(jsonDef, {
        library: true,
        notes: false,
        courses: true,
        proposeWrites: true,
      })
    ).toBe(true);
  });

  it("resolves layered values in strict precedence: default < global < course < document", () => {
    expect(
      resolveLayeredValue("k", { defaultValue: "d" })
    ).toEqual({ key: "k", value: "d", source: "default" });

    expect(
      resolveLayeredValue("k", { defaultValue: "d", global: "g" })
    ).toEqual({ key: "k", value: "g", source: "global" });

    expect(
      resolveLayeredValue("k", { defaultValue: "d", global: "g", course: "c" })
    ).toEqual({ key: "k", value: "c", source: "course" });

    expect(
      resolveLayeredValue("k", {
        defaultValue: "d",
        global: "g",
        course: "c",
        document: "doc",
      })
    ).toEqual({ key: "k", value: "doc", source: "document" });
  });

  it("persists and resolves course/document overrides from SQLite", () => {
    // Initially default
    expect(resolveSetting("learnerLevel")).toEqual({
      key: "learnerLevel",
      value: "intermediate",
      source: "default",
    });

    // Global override
    getDb()
      .insert(schema.appSettings)
      .values({ key: "learnerLevel", value: "advanced", updatedAt: Date.now() })
      .run();
    expect(resolveSetting("learnerLevel")).toEqual({
      key: "learnerLevel",
      value: "advanced",
      source: "global",
    });

    // Course override
    upsertScopeOverride("course", "course-1", "learnerLevel", "beginner");
    expect(resolveSetting("learnerLevel", { courseId: "course-1" })).toEqual({
      key: "learnerLevel",
      value: "beginner",
      source: "course",
    });

    // Document override beats course override
    upsertScopeOverride("document", "doc-1", "learnerLevel", "intermediate");
    expect(
      resolveSetting("learnerLevel", { courseId: "course-1", documentId: "doc-1" })
    ).toEqual({
      key: "learnerLevel",
      value: "intermediate",
      source: "document",
    });

    const all = resolveAllSettings({ courseId: "course-1", documentId: "doc-1" });
    expect(all.learnerLevel.value).toBe("intermediate");
    expect(all.learnerLevel.source).toBe("document");

    // Delete doc override falls back to course override
    expect(deleteScopeOverride("document", "doc-1", "learnerLevel")).toBe(true);
    expect(
      resolveSetting("learnerLevel", { courseId: "course-1", documentId: "doc-1" })
    ).toEqual({
      key: "learnerLevel",
      value: "beginner",
      source: "course",
    });
  });

  it("strips secrets and handles profiles CRUD + apply cleanly", () => {
    expect(isSecretSettingKey("openaiApiKey")).toBe(true);
    expect(isSecretSettingKey("custom_secret_token")).toBe(true);
    expect(isSecretSettingKey("fsrsDailyNewLimit")).toBe(false);

    const stripped = stripSecretsFromSettings({
      dailyGoalMinutes: 45,
      openaiApiKey: "sk-12345",
      customSecret: "top-secret",
    });
    expect(stripped).toEqual({ dailyGoalMinutes: "45" });

    const created = createSettingsProfile({
      name: "Exam Crunch",
      description: "High intensity review",
      settings: {
        dailyGoalMinutes: 90,
        fsrsDailyNewLimit: 50,
        openaiApiKey: "sk-should-be-stripped",
      },
    });
    expect(created.settings.openaiApiKey).toBeUndefined();
    expect(created.settings.dailyGoalMinutes).toBe("90");

    const applied = applySettingsProfile(created.id);
    expect(applied?.appliedCount).toBe(2);
    expect(applied?.profile.isActive).toBe(true);

    const rawAfter = getRawGlobalSettingsMap();
    expect(rawAfter.dailyGoalMinutes).toBe("90");
    expect(rawAfter.fsrsDailyNewLimit).toBe("50");

    const updated = updateSettingsProfile(created.id, {
      name: "Exam Crunch v2",
    });
    expect(updated?.name).toBe("Exam Crunch v2");

    expect(listSettingsProfiles()).toHaveLength(1);
    expect(deleteSettingsProfile(created.id)).toBe(true);
    expect(listSettingsProfiles()).toHaveLength(0);
  });

  it("supports JSON import merge/replace, skips unknown/secret keys, and resets keys", () => {
    const mergeRes = applySettingsJson(
      {
        dailyGoalMinutes: 60,
        explanationStyle: "academic",
        apiKey: "sk-nope",
        unknownFutureKey: "ignored",
      },
      "merge"
    );
    expect(mergeRes.appliedCount).toBe(2);
    expect(mergeRes.skippedKeys).toContain("apiKey");
    expect(mergeRes.skippedKeys).toContain("unknownFutureKey");
    expect(getRawGlobalSettingsMap().dailyGoalMinutes).toBe("60");
    expect(getRawGlobalSettingsMap().explanationStyle).toBe("academic");

    const replaceRes = applySettingsJson({ theme: "dark" }, "replace");
    expect(replaceRes.appliedCount).toBe(1);
    expect(getRawGlobalSettingsMap().theme).toBe("dark");
    // explanationStyle was removed by replace so falls back to default
    expect(getRawGlobalSettingsMap().explanationStyle).toBe("balanced");

    expect(resetGlobalSettingsKeys(["theme"])).toBe(1);
    expect(getRawGlobalSettingsMap().theme).toBe("light");
  });

  it("creates ai_request_logs table via Drizzle migration 0017", () => {
    const db = getDb();
    db.insert(schema.aiRequestLogs)
      .values({
        id: "log-1",
        task: "chat",
        providerId: "prov-1",
        providerName: "Test Provider",
        model: "gpt-test",
        status: "ok",
        latencyMs: 120,
        inputTokens: 10,
        outputTokens: 20,
        errorMessage: "",
        promptPreview: "",
        responsePreview: "",
        scope: "",
        scopeId: "",
        createdAt: Date.now(),
      })
      .run();

    const rows = db.select().from(schema.aiRequestLogs).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].task).toBe("chat");
  });
});
