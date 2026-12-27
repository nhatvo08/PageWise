import { desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { getTodayKey } from "@/lib/utils";
import { dailyMinutes } from "@/lib/learning/study-plan";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { getCardCounts } from "@/features/flashcards/server";
import { listCourses } from "@/features/courses/server";
import { computeDashboardNorthStar } from "./north-star-service";
import type {
  ActivityDayPoint,
  DashboardCourseItem,
  DashboardSummary,
  DashboardWeakSpot,
  RecentDocumentItem,
  RecentNoteItem,
  WeakSpotReason,
} from "./schemas";

const DAY_MS = 86_400_000;
const ACTIVITY_WINDOW_DAYS = 84; // 12 full weeks for 7d/14d bars + 12w heatmap
const ACTIVE_DAY_MIN_SECONDS = 30;
const MAX_WEAK_SPOT_CANDIDATE_DOCS = 8;

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDateKeyToLocalNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function computeStreaks(
  activeDateKeys: Set<string>,
  todayKey: string
): { streakDays: number; bestStreakDays: number } {
  // Current streak (with today grace period if user studied yesterday)
  let streakDays = 0;
  const cursor = parseDateKeyToLocalNoon(todayKey);
  while (true) {
    const key = toLocalDateKey(cursor);
    if (activeDateKeys.has(key)) {
      streakDays++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (key === todayKey && streakDays === 0) {
      cursor.setDate(cursor.getDate() - 1);
      const yKey = toLocalDateKey(cursor);
      if (activeDateKeys.has(yKey)) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
        continue;
      }
      break;
    } else {
      break;
    }
  }

  // Best historical streak
  if (activeDateKeys.size === 0) {
    return { streakDays, bestStreakDays: 0 };
  }
  const sorted = Array.from(activeDateKeys).sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = parseDateKeyToLocalNoon(sorted[i - 1]);
    prev.setDate(prev.getDate() + 1);
    if (toLocalDateKey(prev) === sorted[i]) {
      run++;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  return { streakDays, bestStreakDays: Math.max(best, streakDays) };
}

function classifyWeakSpotReason(u: {
  quizTotal: number;
  quizCorrect: number;
  latestFeynmanScore: number | null;
}): WeakSpotReason {
  if (u.quizTotal > 0 && u.quizCorrect / u.quizTotal < 0.7) {
    return "quiz";
  }
  if (u.latestFeynmanScore !== null && u.latestFeynmanScore < 68) {
    return "feynman";
  }
  return "flashcards";
}

export function getDashboardSummary(nowMs = Date.now()): DashboardSummary {
  const db = getDb();
  const sqlite = getSqlite();
  const nowDate = new Date(nowMs);
  const todayKey = toLocalDateKey(nowDate) || getTodayKey();

  // 1. Settings & AI provider presence
  const goalRow = sqlite
    .prepare("SELECT value FROM app_settings WHERE key = 'dailyGoalMinutes'")
    .get() as { value: string } | undefined;
  const dailyGoalMinutes = dailyMinutes(goalRow?.value);
  const dailyGoalSeconds = dailyGoalMinutes * 60;

  const hasAiProvider = Boolean(
    sqlite.prepare("SELECT 1 FROM ai_providers LIMIT 1").get()
  );

  // 2. Document & Highlight totals (O(1) memory)
  const docCountRow = sqlite
    .prepare("SELECT COUNT(*) AS cnt FROM documents")
    .get() as { cnt: number };
  const hlCountRow = sqlite
    .prepare("SELECT COUNT(*) AS cnt FROM highlights")
    .get() as { cnt: number };

  // 3. Reading logs & Flashcard reviews activity aggregation
  const logRows = sqlite
    .prepare(
      "SELECT date_key AS dateKey, SUM(duration_seconds) AS totalSec FROM reading_logs GROUP BY date_key"
    )
    .all() as Array<{ dateKey: string; totalSec: number }>;

  const secondsByDate = new Map<string, number>();
  const activeDates = new Set<string>();
  for (const r of logRows) {
    const sec = Math.max(0, Math.trunc(r.totalSec || 0));
    secondsByDate.set(r.dateKey, sec);
    if (sec >= ACTIVE_DAY_MIN_SECONDS) {
      activeDates.add(r.dateKey);
    }
  }

  const windowStartDate = parseDateKeyToLocalNoon(todayKey);
  windowStartDate.setDate(windowStartDate.getDate() - (ACTIVITY_WINDOW_DAYS - 1));
  const windowStartMs = new Date(
    windowStartDate.getFullYear(),
    windowStartDate.getMonth(),
    windowStartDate.getDate(),
    0,
    0,
    0,
    0
  ).getTime();

  const reviewDayRows = sqlite
    .prepare(
      `SELECT date(reviewed_at / 1000, 'unixepoch', 'localtime') AS dateKey,
              SUM(CASE WHEN reviewed_at >= ? THEN 1 ELSE 0 END) AS windowCnt
       FROM flashcard_reviews
       WHERE reviewed_at > 0
       GROUP BY dateKey`
    )
    .all(windowStartMs) as Array<{ dateKey: string | null; windowCnt: number }>;

  const reviewsByDate = new Map<string, number>();
  for (const r of reviewDayRows) {
    if (!r.dateKey) continue;
    activeDates.add(r.dateKey);
    if (r.windowCnt > 0) {
      reviewsByDate.set(r.dateKey, r.windowCnt);
    }
  }

  const cutoff7d = nowMs - 7 * DAY_MS;
  const retentionRow = sqlite
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN rating != 'again' THEN 1 ELSE 0 END), 0) AS passed
       FROM flashcard_reviews
       WHERE reviewed_at >= ? AND reviewed_at <= ?`
    )
    .get(cutoff7d, nowMs) as { total: number; passed: number };
  const reviews7d = retentionRow?.total ?? 0;
  const passed7d = retentionRow?.passed ?? 0;

  const retentionRate7d =
    reviews7d > 0 ? Math.round((passed7d / reviews7d) * 100) : null;

  const todaySeconds = secondsByDate.get(todayKey) || 0;
  const { streakDays, bestStreakDays } = computeStreaks(activeDates, todayKey);

  // Build continuous 84-day series ending on todayKey
  const activityDays: ActivityDayPoint[] = [];
  const dayCursor = new Date(windowStartDate.getTime());
  for (let i = 0; i < ACTIVITY_WINDOW_DAYS; i++) {
    const key = toLocalDateKey(dayCursor);
    const readingSeconds = secondsByDate.get(key) || 0;
    const reviewsCount = reviewsByDate.get(key) || 0;
    activityDays.push({
      dateKey: key,
      readingSeconds,
      reviewsCount,
      goalMet: readingSeconds >= dailyGoalSeconds,
    });
    dayCursor.setDate(dayCursor.getDate() + 1);
  }

  // 4. Flashcard counts & limits
  const counts = getCardCounts(nowMs);
  const {
    totalCnt: totalFlashcards,
    dueCnt: dueFlashcards,
    cardLimits,
    rawDue,
  } = counts();

  // 5. Recent Documents (metadata only — never fetch rendered_json / toc_json)
  const recentDocRows = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      author: schema.documents.author,
      fileType: schema.documents.fileType,
      folder: schema.documents.folder,
      currentUnit: schema.documents.currentUnit,
      totalUnits: schema.documents.totalUnits,
      readingProgress: schema.documents.readingProgress,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .limit(4)
    .all();

  const recentDocuments: RecentDocumentItem[] = recentDocRows.map((d) => ({
    id: d.id,
    title: d.title,
    author: d.author || "",
    fileType: d.fileType,
    folder: d.folder || "",
    currentUnit: Math.max(1, d.currentUnit || 1),
    totalUnits: Math.max(1, d.totalUnits || 1),
    readingProgress: Math.max(
      0,
      Math.min(100, Math.round(d.readingProgress || 0))
    ),
    dueFlashcards: counts([d.id]).dueCnt,
    lastOpenedAt: d.lastOpenedAt,
  }));

  // 6. Weak Spots across up to 8 recently opened documents that have learning signals
  const candidateDocs = sqlite
    .prepare(
      `SELECT d.id, d.title
       FROM documents d
       WHERE EXISTS (SELECT 1 FROM quizzes q JOIN quiz_attempts qa ON qa.quiz_id = q.id WHERE q.document_id = d.id)
          OR EXISTS (SELECT 1 FROM feynman_checks fc WHERE fc.document_id = d.id)
          OR EXISTS (SELECT 1 FROM flashcards f WHERE f.document_id = d.id AND (f.reps > 0 OR f.lapses > 0))
       ORDER BY d.last_opened_at DESC
       LIMIT ?`
    )
    .all(MAX_WEAK_SPOT_CANDIDATE_DOCS) as Array<{ id: string; title: string }>;

  const allWeakSpots: DashboardWeakSpot[] = [];
  for (const doc of candidateDocs) {
    const report = computeDocumentMastery(doc.id);
    for (const u of report.weakSpots) {
      allWeakSpots.push({
        documentId: doc.id,
        documentTitle: doc.title,
        unitIndex: u.unitIndex,
        unitLabel: u.unitLabel,
        masteryScore: Math.max(0, Math.min(100, u.masteryScore ?? 0)),
        reason: classifyWeakSpotReason(u),
        topicPreview: u.missedTopics[0] || u.feynmanVerdict || "",
      });
    }
  }
  const weakSpots = allWeakSpots
    .sort((a, b) => a.masteryScore - b.masteryScore)
    .slice(0, 4);

  // 7. Courses prioritized by nearest upcoming exam date, then recently updated
  const allCourses = listCourses();
  const courses: DashboardCourseItem[] = allCourses
    .slice()
    .sort((a, b) => {
      const aUpcoming = Boolean(a.examDate && a.examDate >= todayKey);
      const bUpcoming = Boolean(b.examDate && b.examDate >= todayKey);
      if (aUpcoming && bUpcoming) {
        return (a.examDate as string).localeCompare(b.examDate as string);
      }
      if (aUpcoming) return -1;
      if (bUpcoming) return 1;
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, 4)
    .map((c) => ({
      id: c.id,
      title: c.title,
      color: c.color,
      examDate: c.examDate,
      documentCount: c.documentCount,
      dueFlashcardsCount: c.dueFlashcardsCount,
      avgReadingProgress: Math.max(0, Math.min(100, c.avgReadingProgress)),
    }));

  // 8. Recent / Pinned Notes & Today's Daily Note ID
  const noteRows = sqlite
    .prepare(
      `SELECT n.id, n.title, n.category, n.is_pinned AS isPinned,
              n.document_id AS documentId, COALESCE(d.title, '') AS documentTitle,
              n.updated_at AS updatedAt
       FROM notes n
       LEFT JOIN documents d ON d.id = n.document_id
       ORDER BY n.is_pinned DESC, n.updated_at DESC
       LIMIT 4`
    )
    .all() as Array<{
    id: string;
    title: string;
    category: string;
    isPinned: number;
    documentId: string | null;
    documentTitle: string;
    updatedAt: number;
  }>;

  const recentNotes: RecentNoteItem[] = noteRows.map((n) => ({
    id: n.id,
    title: n.title,
    category: n.category,
    isPinned: Boolean(n.isPinned),
    documentId: n.documentId,
    documentTitle: n.documentTitle,
    updatedAt: n.updatedAt,
  }));

  const todayDailyNoteRow = db
    .select({ id: schema.notes.id })
    .from(schema.notes)
    .where(eq(schema.notes.dailyDate, todayKey))
    .get();

  return {
    todayKey,
    todayDailyNoteId: todayDailyNoteRow?.id ?? null,
    kpis: {
      todaySeconds,
      dailyGoalMinutes,
      streakDays,
      bestStreakDays,
      dueFlashcards,
      waitingFlashcards: Math.max(0, rawDue - dueFlashcards),
      totalFlashcards,
      cardLimits,
      retentionRate7d,
      reviews7d,
      totalDocuments: docCountRow.cnt,
      totalHighlights: hlCountRow.cnt,
      hasAiProvider,
    },
    northStar: computeDashboardNorthStar(nowMs),
    activityDays,
    recentDocuments,
    weakSpots,
    courses,
    recentNotes,
  };
}
