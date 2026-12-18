import "./helpers/legacy-route-context";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createId } from "@/lib/utils";
import {
  dashboardSummarySchema,
  getDashboardSummary,
} from "@/features/dashboard/server";
import { GET as getDashboardRoute } from "@/app/api/dashboard/route";

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shiftDays(base: Date, delta: number): Date {
  const copy = new Date(base.getTime());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

describe("Dashboard service & API", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-dash-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns valid empty defaults on a fresh database", () => {
    const summary = getDashboardSummary();
    const parsed = dashboardSummarySchema.parse(summary);

    expect(parsed.activityDays).toHaveLength(84);
    expect(parsed.activityDays[83].dateKey).toBe(parsed.todayKey);
    expect(parsed.kpis.todaySeconds).toBe(0);
    expect(parsed.kpis.dailyGoalMinutes).toBe(30);
    expect(parsed.kpis.streakDays).toBe(0);
    expect(parsed.kpis.bestStreakDays).toBe(0);
    expect(parsed.kpis.retentionRate7d).toBeNull();
    expect(parsed.kpis.reviews7d).toBe(0);
    expect(parsed.kpis.hasAiProvider).toBe(false);
    expect(parsed.recentDocuments).toEqual([]);
    expect(parsed.weakSpots).toEqual([]);
    expect(parsed.courses).toEqual([]);
    expect(parsed.recentNotes).toEqual([]);
    expect(parsed.todayDailyNoteId).toBeNull();
  });

  it("computes streaks (including grace period & best streak), 7d retention, weak spots, courses, and notes", async () => {
    const db = getDb();
    const now = new Date();
    const nowMs = now.getTime();
    const todayKey = toLocalDateKey(now);

    const docA = await ingestDocument({
      buffer: Buffer.from("# Systems\n\n## Caching\nCache coherence basics.\n", "utf8"),
      fileName: "systems.md",
      folder: "CS",
      tags: ["systems"],
    });
    const docB = await ingestDocument({
      buffer: Buffer.from("# Algorithms\n\n## Graphs\nShortest paths.\n", "utf8"),
      fileName: "algo.md",
      folder: "CS",
      tags: ["algo"],
    });

    // Configure daily goal = 20 minutes (1200s)
    db.insert(schema.appSettings)
      .values({ key: "dailyGoalMinutes", value: "20", updatedAt: nowMs })
      .run();

    // Reading logs:
    // - Current streak via yesterday grace period: -1d (1500s, goal met), -2d (600s) -> streakDays = 2
    // - Earlier historical streak: -20d, -19d, -18d, -17d -> bestStreakDays = 4
    const logs = [
      { delta: -1, sec: 1500 },
      { delta: -2, sec: 600 },
      { delta: -20, sec: 900 },
      { delta: -19, sec: 900 },
      { delta: -18, sec: 900 },
      { delta: -17, sec: 900 },
    ];
    for (const l of logs) {
      db.insert(schema.readingLogs)
        .values({
          id: createId("log"),
          dateKey: toLocalDateKey(shiftDays(now, l.delta)),
          documentId: docA.id,
          durationSeconds: l.sec,
          unitsRead: 1,
          updatedAt: nowMs,
        })
        .run();
    }

    // Flashcards & reviews: 3 reviews in last 7 days (2 good, 1 again => 67% retention),
    // plus 1 old review 15 days ago (excluded from 7d retention)
    const cardId = createId("fc");
    db.insert(schema.flashcards)
      .values({
        id: cardId,
        documentId: docA.id,
        front: "What is MESI?",
        back: "Cache coherence protocol",
        unitIndex: 1,
        unitLabel: "Section 1",
        reps: 3,
        lapses: 1,
        stability: 4,
        difficulty: 5,
        scheduledDays: 4,
        state: 2,
        dueAt: nowMs - 1000, // due now
        createdAt: nowMs - 16 * 86_400_000,
      })
      .run();

    const reviewTimes = [
      { ts: nowMs - 1 * 86_400_000, rating: "good" },
      { ts: nowMs - 2 * 86_400_000, rating: "good" },
      { ts: nowMs - 3 * 86_400_000, rating: "again" },
      { ts: nowMs - 15 * 86_400_000, rating: "again" },
    ];
    for (const r of reviewTimes) {
      db.insert(schema.flashcardReviews)
        .values({
          id: createId("rev"),
          flashcardId: cardId,
          documentId: docA.id,
          rating: r.rating,
          stateBefore: 2,
          stateAfter: 2,
          stabilityAfter: 4,
          difficultyAfter: 5,
          scheduledDays: 4,
          reviewedAt: r.ts,
        })
        .run();
    }

    // Low Feynman check on docB unit 1 -> should surface as weak spot
    db.insert(schema.feynmanChecks)
      .values({
        id: createId("feyn"),
        documentId: docB.id,
        unitIndex: 1,
        unitLabel: "Graphs",
        score: 42,
        verdict: "Missed Dijkstra negative-edge condition",
        feedbackMarkdown: "Review edge weights.",
        createdAt: nowMs,
      })
      .run();

    // Courses: one with exam in 5 days, one in 20 days, one without exam
    const examSoon = toLocalDateKey(shiftDays(now, 5));
    const examLater = toLocalDateKey(shiftDays(now, 20));
    db.insert(schema.courses)
      .values([
        {
          id: "course-no-exam",
          title: "General Reading",
          description: "",
          color: "#059669",
          examDate: null,
          createdAt: nowMs,
          updatedAt: nowMs + 500,
        },
        {
          id: "course-later",
          title: "Algorithms",
          description: "",
          color: "#7c3aed",
          examDate: examLater,
          createdAt: nowMs,
          updatedAt: nowMs,
        },
        {
          id: "course-soon",
          title: "Operating Systems",
          description: "",
          color: "#2563eb",
          examDate: examSoon,
          createdAt: nowMs,
          updatedAt: nowMs - 500,
        },
      ])
      .run();

    // Notes: 1 pinned older note + 1 today's daily note
    const pinnedId = createId("note");
    const dailyId = createId("note");
    db.insert(schema.notes)
      .values([
        {
          id: pinnedId,
          documentId: docA.id,
          title: "Pinned Architecture Notes",
          content: "Key takeaways",
          isPinned: 1,
          createdAt: nowMs - 10_000,
          updatedAt: nowMs - 10_000,
        },
        {
          id: dailyId,
          documentId: null,
          title: `Daily Note ${todayKey}`,
          content: "Today plan",
          dailyDate: todayKey,
          sourceType: "daily",
          isPinned: 0,
          createdAt: nowMs,
          updatedAt: nowMs,
        },
      ])
      .run();

    const summary = getDashboardSummary(nowMs);
    const parsed = dashboardSummarySchema.parse(summary);

    // Streak & retention
    expect(parsed.kpis.dailyGoalMinutes).toBe(20);
    // Yesterday (-1), -2d, and -3d (review) form a 3-day active streak via today grace period
    expect(parsed.kpis.streakDays).toBe(3);
    expect(parsed.kpis.bestStreakDays).toBe(4);
    expect(parsed.kpis.reviews7d).toBe(3);
    expect(parsed.kpis.retentionRate7d).toBe(67);
    expect(parsed.kpis.totalDocuments).toBe(2);
    expect(parsed.kpis.dueFlashcards).toBe(1);

    // Activity day for yesterday has 1500s (>= 1200s goalMet = true) and 1 review
    const yesterdayKey = toLocalDateKey(shiftDays(now, -1));
    const yPoint = parsed.activityDays.find((d) => d.dateKey === yesterdayKey);
    expect(yPoint?.readingSeconds).toBe(1500);
    expect(yPoint?.reviewsCount).toBe(1);
    expect(yPoint?.goalMet).toBe(true);

    // Weak spots include docB Graphs (score 42)
    expect(parsed.weakSpots.length).toBeGreaterThanOrEqual(1);
    const graphSpot = parsed.weakSpots.find((w) => w.documentId === docB.id);
    expect(graphSpot).toBeDefined();
    expect(graphSpot?.masteryScore).toBe(42);
    expect(graphSpot?.reason).toBe("feynman");

    // Courses sorted by nearest upcoming examDate first
    expect(parsed.courses.map((c) => c.id)).toEqual([
      "course-soon",
      "course-later",
      "course-no-exam",
    ]);

    // Notes: pinned first + todayDailyNoteId detected
    expect(parsed.todayDailyNoteId).toBe(dailyId);
    expect(parsed.recentNotes[0].id).toBe(pinnedId);
    expect(parsed.recentNotes[0].isPinned).toBe(true);
    expect(parsed.recentNotes[0].documentTitle).toBeTruthy();

    // API route returns 200 and matches schema
    const res = await getDashboardRoute();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(() => dashboardSummarySchema.parse(body)).not.toThrow();
  });
});
