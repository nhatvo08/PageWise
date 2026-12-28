import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  computeNextRunAt,
  createScheduledWorkflow,
  deleteScheduledWorkflow,
  listScheduledWorkflows,
  listStarterPlaybookCards,
  playbooks,
  runDueScheduledWorkflows,
  updateScheduledWorkflow,
} from "@/features/chat-extensions/server";

let tmpDir = "";

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-scheduler-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PAGEWISE_DATA_DIR;
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe("Scheduled Workflows, Catch-up Study Briefings & Starter Playbooks", () => {
  it("computes strictly future nextRunAt for daily, weekly, and interval expressions", () => {
    const base = new Date("2026-06-15T10:30:00").getTime(); // Monday
    expect(computeNextRunAt("daily@08:00", base)).toBeGreaterThan(base);
    expect(computeNextRunAt("weekly@mon:08:00", base)).toBeGreaterThan(base);
    expect(computeNextRunAt("interval@6h", base)).toBe(base + 6 * 3_600_000);
  });

  it("performs CRUD and runs single catch-up briefing with grounded SQLite study stats", async () => {
    const db = getDb();
    const now = Date.now();

    // Seed an unfinished document, a due leech flashcard, and a fragile concept
    db.insert(schema.documents)
      .values({
        id: "doc_brief_1",
        title: "Linear Algebra Done Right",
        fileType: "pdf",
        fileName: "ladr.pdf",
        filePath: "ladr.pdf",
        totalUnits: 12,
        currentUnit: 4,
        readingProgress: 33,
        createdAt: now - 10_000,
        lastOpenedAt: now - 5_000,
      })
      .run();

    db.insert(schema.flashcards)
      .values({
        id: "fc_1",
        documentId: "doc_brief_1",
        front: "Define eigenvalue",
        back: "Av = λv",
        dueAt: now - 1000,
        isLeech: 1,
        isSuspended: 0,
        createdAt: now - 10_000,
      })
      .run();

    db.insert(schema.concepts)
      .values({
        id: "c_1",
        documentId: "doc_brief_1",
        slug: "spectral-theorem",
        title: "Spectral Theorem",
        masteryTier: "fragile",
        unitLabel: "Chapter 7",
        createdAt: now - 10_000,
        updatedAt: now - 10_000,
      })
      .run();

    const created = createScheduledWorkflow(
      {
        name: "Morning Briefing",
        kind: "daily_briefing",
        scheduleExpr: "daily@08:00",
        locale: "en",
      },
      now
    );
    expect(listScheduledWorkflows()).toHaveLength(1);

    // Simulate schedule being overdue by 3 days (offline laptop catch-up)
    const threeDaysAgo = now - 3 * 86_400_000;
    db.update(schema.chatScheduledWorkflows)
      .set({ nextRunAt: threeDaysAgo })
      .where(eq(schema.chatScheduledWorkflows.id, created.id))
      .run();

    const tick1 = await runDueScheduledWorkflows({ nowMs: now, skipAi: true });
    expect(tick1.errors).toBe(0);
    expect(tick1.ran).toHaveLength(1);

    // Immediate second tick must NOT spam duplicate briefings
    const tick2 = await runDueScheduledWorkflows({ nowMs: now + 1000, skipAi: true });
    expect(tick2.ran).toHaveLength(0);

    const session = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, tick1.ran[0].sessionId))
      .get();
    expect(session?.title).toContain("[Briefing]");
    const settings = JSON.parse(session?.settingsJson || "{}") as {
      isBriefing?: boolean;
      hasUnreadBriefing?: boolean;
    };
    expect(settings.isBriefing).toBe(true);
    expect(settings.hasUnreadBriefing).toBe(true);

    const msgs = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, tick1.ran[0].sessionId))
      .all();
    const assistantText = msgs.find((m) => m.role === "assistant")?.content || "";
    expect(assistantText).toContain("Spectral Theorem");
    expect(assistantText).toContain("Linear Algebra Done Right");
    expect(assistantText).toContain("1");

    const updated = updateScheduledWorkflow({ id: created.id, enabled: false }, now);
    expect(updated.enabled).toBe(false);
    expect(deleteScheduledWorkflow(created.id).deleted).toBe(true);
  });

  it("exposes starter playbook cards backed by valid v2 manifests including python-data-lab", () => {
    const cards = listStarterPlaybookCards("vi");
    const manifests = playbooks("vi");
    expect(cards.length).toBeGreaterThanOrEqual(4);
    for (const card of cards) {
      expect(manifests.some((m) => m.id === card.id)).toBe(true);
    }
    expect(manifests.some((m) => m.id === "python-data-lab")).toBe(true);
  });
});
