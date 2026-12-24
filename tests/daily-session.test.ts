import { createFlashcard, createFlashcardSchema } from "@/features/flashcards/server";
import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { buildDailyGuidedSession } from "@/features/dashboard/server";
import { ingestDocument } from "@/lib/adapters";

let root: string;
const previous = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  resetDbForTests();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "pw-test-"));
  process.env.PAGEWISE_DATA_DIR = root;
  getSqlite();
});
afterEach(() => {
  resetDbForTests();
  if (previous === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = previous;
  fs.rmSync(root, { recursive: true, force: true });
});

it.each([5, 10, 20, 30] as const)("allocates %i minutes without AI", async minutes => {
  const empty = buildDailyGuidedSession(minutes);
  expect(empty.steps[0].kind).toBe("library");
  await ingestDocument({ buffer: Buffer.from("# Seed\n\nDaily lesson"), fileName: "seed.md", fileType: "md" });
  const session = buildDailyGuidedSession(minutes);
  expect(session.steps.length).toBeGreaterThanOrEqual(2);
  expect(session.steps.length).toBeLessThanOrEqual(4);
  expect(session.steps.every(s => s.offlineCapable && s.estimatedMinutes > 0)).toBe(true);
  expect(session.steps.reduce((total, s) => total + s.estimatedMinutes, 0)).toBe(minutes);
  expect(session.steps[0].href).toMatch(/^\/reader\/.+\?unit=1/);
});

it("keeps extra practice optional once the goal is met", async () => {
  const doc = await ingestDocument({ buffer: Buffer.from("# Daily lesson"), fileName: "daily.md" });
  getSqlite().prepare("INSERT INTO reading_logs (id, date_key, duration_seconds, document_id, updated_at) VALUES (?, ?, ?, ?, ?)").run("daily", "2026-01-12", 3600, doc.id, Date.now());
  expect(buildDailyGuidedSession(10, new Date(2026, 0, 12, 12).getTime()).goalMet).toBe(true);
});

it("uses the current FSRS queue and respects zero new cards", async () => {
  const doc = await ingestDocument({ buffer: Buffer.from("# Recall lesson"), fileName: "recall.md" });
  createFlashcard(createFlashcardSchema.parse({ documentId: doc.id, front: "Question", back: "Answer" }));
  const now = Date.now() + 1000;
  expect(buildDailyGuidedSession(5, now).steps[0].kind).toBe("cards");
  getSqlite().prepare("INSERT INTO app_settings(key,value,updated_at) VALUES ('fsrsDailyNewLimit','0',?)").run(now);
  expect(buildDailyGuidedSession(5, now).steps.some(s => s.kind === "cards")).toBe(false);
});
