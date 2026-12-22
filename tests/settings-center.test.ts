import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createFlashcard, updateOrReviewFlashcard } from "@/features/flashcards/server";
import { getOrCreateDailyNote } from "@/features/notes/server";
import { isSettingModified, searchSettingsDefinitions, settingsRegistry, settingsSectionRegistry } from "@/core";
import { parseAppSettingsRecord } from "@/features/settings";
import {
  applySettingsJson, applySettingsProfile, createSettingsProfile, getRawGlobalSettingsMap,
  resetGlobalSettingsKeys, saveAppSettings,
} from "@/features/settings/server";

describe("Settings center", () => {
  const previousDir = process.env.PAGEWISE_DATA_DIR;
  let dir: string;
  beforeEach(() => {
    resetDbForTests();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-preferences-"));
    process.env.PAGEWISE_DATA_DIR = dir;
  });
  afterEach(() => {
    resetDbForTests();
    if (previousDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = previousDir;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("resolves every stored field to a navigable section and starts with no false changes", () => {
    const raw = getRawGlobalSettingsMap();
    const parsed: Record<string, unknown> = { ...raw, ...parseAppSettingsRecord(raw) };
    expect(Object.keys(raw).sort()).toEqual(settingsRegistry.list().map(d => d.id).sort());
    for (const d of settingsRegistry.list()) {
      expect(settingsSectionRegistry.get(d.section), d.id).toBeDefined();
      expect(isSettingModified(d, parsed[d.id]), d.id).toBe(false);
    }
    expect(searchSettingsDefinitions("loi thoai").map(d => d.id)).toContain("videoFollow");
    expect(searchSettingsDefinitions("Library imports").map(d => d.id)).toContain("librarySort");
  });

  it("round trips feature changes via the app endpoint service, profiles and reset", () => {
    saveAppSettings({ videoMode: "repeat", videoFollow: "false", libraryFolder: "Tiếng Việt", flashcardCount: 12 });
    const profile = createSettingsProfile({ name: "Practice" });
    resetGlobalSettingsKeys(["videoMode", "flashcardCount"]);
    expect(parseAppSettingsRecord(getRawGlobalSettingsMap())).toMatchObject({
      videoMode: "continuous", flashcardCount: 5, videoFollow: false,
    });
    applySettingsProfile(profile.id);
    expect(parseAppSettingsRecord(getRawGlobalSettingsMap())).toMatchObject({
      videoMode: "repeat", flashcardCount: 12, videoFollow: false, libraryFolder: "Tiếng Việt",
    });
  });

  it("rejects invalid batches and skips invalid individual fields on JSON merge", () => {
    for (const bad of [{ flashcardCount: 13 }, { libraryFolder: "x".repeat(61) }, { videoFollow: "yes" }, { videoMode: "bad" }]) {
      expect(() => saveAppSettings({ librarySort: "new", ...bad })).toThrow();
    }
    expect(getRawGlobalSettingsMap().librarySort).toBe("recent");
    expect(applySettingsJson({ videoMode: "bad", flashcardCount: 0, librarySort: "title" }, "merge"))
      .toEqual({ appliedCount: 1, skippedKeys: ["videoMode", "flashcardCount"] });
    expect(parseAppSettingsRecord({ videoMode: "??", flashcardCount: "999" })).toMatchObject({
      videoMode: "continuous", flashcardCount: 5,
    });
  });

  it("uses saved chunk limits and applies automatic leech suspension reversibly", async () => {
    saveAppSettings({
      fsrsLeechThreshold: 2,
      fsrsAdvancedSettings: JSON.stringify({ leechAction: "suspend" }),
      ragSettings: JSON.stringify({ chunkSizeChars: 400, chunkOverlapChars: 0, autoEmbedOnUpload: false }),
    });
    const doc = await ingestDocument({ buffer: Buffer.from("# Study\n\n" + "Study notes. ".repeat(96)), fileName: "study.md" });
    const chunks = getDb().select().from(schema.documentChunks).all();
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every(row => row.content.length <= 400)).toBe(true);
    const card = createFlashcard({ documentId: doc.id, front: "Front", back: "Back", cardType: "qa", unitIndex: 1, unitLabel: "1" });
    getDb().update(schema.flashcards).set({ state: 2, reps: 3, lapses: 1, stability: 5, difficulty: 6 })
      .where(eq(schema.flashcards.id, card.id)).run();
    const review = updateOrReviewFlashcard(card.id, { rating: "again" });
    expect(review.flashcard?.isSuspended).toBe(true);
    const undone = updateOrReviewFlashcard(card.id, { action: "undo_review", reviewId: review.reviewId ?? undefined });
    expect(undone.flashcard?.isSuspended).toBe(false);
  });

  it("formats new daily notes and retains date identity after a preference change", () => {
    saveAppSettings({ knowledgeWorkspaceSettings: JSON.stringify({ vaultDailyNoteFormat: "DD-MM-YYYY" }) });
    const input = { date: "2026-12-22", locale: "vi" as const };
    const original = getOrCreateDailyNote(input);
    expect(original.note.title).toBe("22-12-2026");
    resetGlobalSettingsKeys(["knowledgeWorkspaceSettings"]);
    expect(getOrCreateDailyNote(input).note.id).toBe(original.note.id);
  });

  it("scaffolds the feature section and its static registration without modifying existing modules", () => {
    const cli = path.resolve("scripts/scaffold.mjs");
    for (const name of ["writing-lab", "writing-tools"]) {
      execFileSync(process.execPath, [cli, "feature", name], { cwd: dir });
    }
    const modules = path.join(dir, "src/features/settings/modules");
    const index = fs.readFileSync(path.join(modules, "index.ts"), "utf8");
    expect(index).toContain('from "./writing-lab"');
    expect(index).toContain('from "./writing-tools"');
    expect(fs.readFileSync(path.join(modules, "writing-lab.ts"), "utf8")).toContain("pin.feature-writing-lab");
  });
});
