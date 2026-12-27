import { and, desc, eq, inArray, lte } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, getTodayKey, safeJsonParse } from "@/lib/utils";
import { computeCardRetrievability } from "@/lib/learning/fsrs";
import { parseLearningMode } from "@/lib/learning/retention";
import { ensureTocFallbackConcepts } from "@/features/concepts/server";
import { getCardCounts, getFsrsPolicyConfig } from "@/features/flashcards/server";
import { ApiError } from "@/shared/api/route-handler";
import {
  createStudySessionSchema,
  type CreateStudySessionInput,
  type StudyLauncherContext,
  type StudySessionPlanItem,
  type StudySessionReceipt,
  type StudySessionScope,
  type StudySessionState,
  type StudySessionStepRecord,
  type SubmitStudyStepInput,
} from "./schemas";
import {
  triageStudySessionItems,
  type TriageCardCandidate,
  type TriageMisconceptionCandidate,
  type TriageTransferCandidate,
} from "./triage";
import { interleaveSessionPlan } from "./interleaver";
import { executeStudySessionUpdate } from "./step-executor";

const DAY_MS = 86_400_000;

interface StoredPlanPayload {
  items: StudySessionPlanItem[];
  deferredCount: number;
  estimatedTotalSeconds: number;
}

interface StoredProgressPayload {
  completedSteps: StudySessionStepRecord[];
}

function serializeSessionRow(
  row: typeof schema.studySessions.$inferSelect
): StudySessionState {
  const plan = safeJsonParse<StoredPlanPayload>(row.planJson, {
    items: [],
    deferredCount: 0,
    estimatedTotalSeconds: 0,
  });
  const progress = safeJsonParse<StoredProgressPayload>(row.progressJson, {
    completedSteps: [],
  });
  const receipt = row.receiptJson
    ? safeJsonParse<StudySessionReceipt | null>(row.receiptJson, null)
    : null;

  return {
    id: row.id,
    scopeType: (row.scopeType || "global") as StudySessionScope,
    scopeId: row.scopeId ?? null,
    learningMode: parseLearningMode(row.learningMode) ?? "deep_mastery",
    budgetMinutes: row.budgetMinutes,
    status: (row.status || "active") as "active" | "completed" | "abandoned",
    deferredCount: plan.deferredCount ?? 0,
    estimatedTotalSeconds: plan.estimatedTotalSeconds ?? 0,
    items: Array.isArray(plan.items) ? plan.items : [],
    completedSteps: Array.isArray(progress.completedSteps)
      ? progress.completedSteps
      : [],
    activeSeconds: row.activeSeconds,
    receipt,
    startedAt: row.startedAt,
    completedAt: row.completedAt ?? null,
  };
}

export function getStudyLauncherContext(
  scopeType?: StudySessionScope,
  scopeId?: string | null,
  nowMs = Date.now()
): StudyLauncherContext {
  const db = getDb();
  const sqlite = getSqlite();

  const activeRows = db
    .select()
    .from(schema.studySessions)
    .where(eq(schema.studySessions.status, "active"))
    .orderBy(desc(schema.studySessions.startedAt))
    .all();

  const activeMatch = activeRows.find((r) => {
    if (!scopeType) return true;
    return r.scopeType === scopeType && (r.scopeId ?? null) === (scopeId ?? null);
  });

  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .orderBy(desc(schema.documents.lastOpenedAt))
    .all();

  const counts = getCardCounts(nowMs);
  const courses = db
    .select({
      id: schema.courses.id,
      title: schema.courses.title,
      learningMode: schema.courses.learningMode,
      examDate: schema.courses.examDate,
    })
    .from(schema.courses)
    .orderBy(desc(schema.courses.updatedAt))
    .all();

  const hasAiProvider = Boolean(
    sqlite.prepare("SELECT 1 FROM ai_providers LIMIT 1").get()
  );

  return {
    activeSession: activeMatch ? serializeSessionRow(activeMatch) : null,
    documents: docs.map((d) => ({
      id: d.id,
      title: d.title,
      dueCount: counts([d.id]).dueCnt,
    })),
    courses: courses.map((c) => ({
      id: c.id,
      title: c.title,
      learningMode: parseLearningMode(c.learningMode) ?? "deep_mastery",
      examDate: c.examDate ?? null,
    })),
    hasAiProvider,
  };
}

export function getStudySessionById(sessionId: string): StudySessionState {
  const db = getDb();
  const row = db
    .select()
    .from(schema.studySessions)
    .where(eq(schema.studySessions.id, sessionId))
    .get();
  if (!row) throw new ApiError(404, "Study session not found");
  return serializeSessionRow(row);
}

export function createOrResumeStudySession(
  raw: CreateStudySessionInput,
  nowMs = Date.now()
): { session: StudySessionState; resumed: boolean } {
  const parsed = createStudySessionSchema.parse(raw);
  const db = getDb();
  const scopeId = parsed.scopeId ?? null;

  if (!parsed.forceNew) {
    const active = db
      .select()
      .from(schema.studySessions)
      .where(
        and(
          eq(schema.studySessions.status, "active"),
          eq(schema.studySessions.scopeType, parsed.scopeType)
        )
      )
      .orderBy(desc(schema.studySessions.startedAt))
      .all()
      .find((r) => (r.scopeId ?? null) === scopeId);
    if (active) {
      return { session: serializeSessionRow(active), resumed: true };
    }
  }

  // Resolve target documents & exam urgency
  let scopedDocIds: string[] | null = null;
  const urgentDocIds = new Set<string>();
  const todayKey = getTodayKey();
  const courseLinks = db
    .select({
      courseId: schema.courseDocuments.courseId,
      documentId: schema.courseDocuments.documentId,
      examDate: schema.courses.examDate,
    })
    .from(schema.courseDocuments)
    .innerJoin(schema.courses, eq(schema.courseDocuments.courseId, schema.courses.id))
    .all();

  for (const link of courseLinks) {
    if (link.examDate && link.examDate >= todayKey) {
      const days = Math.ceil((Date.parse(`${link.examDate}T00:00:00`) - nowMs) / DAY_MS);
      if (days <= 21) urgentDocIds.add(link.documentId);
    }
  }

  if (parsed.scopeType === "document" && scopeId) {
    scopedDocIds = [scopeId];
  } else if (parsed.scopeType === "course" && scopeId) {
    scopedDocIds = courseLinks
      .filter((l) => l.courseId === scopeId)
      .map((l) => l.documentId);
  }

  const allDocs =
    scopedDocIds === null
      ? db.select({ id: schema.documents.id, title: schema.documents.title }).from(schema.documents).all()
      : scopedDocIds.length === 0
        ? []
        : db
            .select({ id: schema.documents.id, title: schema.documents.title })
            .from(schema.documents)
            .where(inArray(schema.documents.id, scopedDocIds))
            .all();
  const docTitleMap = new Map(allDocs.map((d) => [d.id, d.title]));
  const docIds = allDocs.map((d) => d.id);

  // Offline-first safety: ensure scoped docs with 0 concepts get instant TOC fallback concepts
  if (docIds.length > 0) {
    const existingConceptDocs = new Set(
      db
        .select({ documentId: schema.concepts.documentId })
        .from(schema.concepts)
        .where(inArray(schema.concepts.documentId, docIds))
        .all()
        .map((r) => r.documentId)
    );
    for (const dId of docIds.slice(0, 4)) {
      if (!existingConceptDocs.has(dId)) {
        try {
          ensureTocFallbackConcepts(dId);
        } catch {
          // ignore
        }
      }
    }
  }

  const conceptRows =
    docIds.length > 0
      ? db
          .select()
          .from(schema.concepts)
          .where(inArray(schema.concepts.documentId, docIds))
          .all()
      : [];
  const conceptById = new Map(conceptRows.map((c) => [c.id, c]));
  const conceptByDocUnit = new Map<string, typeof schema.concepts.$inferSelect>();
  for (const c of conceptRows) {
    const k = `${c.documentId}:${c.unitIndex}`;
    if (!conceptByDocUnit.has(k)) conceptByDocUnit.set(k, c);
  }

  // Due & non-suspended flashcards
  const dueCards =
    docIds.length > 0
      ? db
          .select()
          .from(schema.flashcards)
          .where(
            and(
              inArray(schema.flashcards.documentId, docIds),
              eq(schema.flashcards.isSuspended, 0),
              lte(schema.flashcards.dueAt, nowMs)
            )
          )
          .all()
          .filter((c) => !(c.buriedUntil && c.buriedUntil > nowMs))
      : [];

  const cardCandidates: TriageCardCandidate[] = dueCards.map((c) => {
    const concept =
      (c.conceptId ? conceptById.get(c.conceptId) : undefined) ??
      conceptByDocUnit.get(`${c.documentId}:${c.unitIndex}`);
    return {
      id: c.id,
      documentId: c.documentId,
      documentTitle: docTitleMap.get(c.documentId) || "",
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel || `#${c.unitIndex}`,
      conceptId: concept?.id ?? null,
      conceptTitle: concept?.title || c.unitLabel || `#${c.unitIndex}`,
      front: c.front,
      back: c.back,
      cardType: c.cardType,
      state: c.state,
      reps: c.reps,
      lapses: c.lapses,
      scheduledDays: c.scheduledDays,
      isLeech: c.isLeech === 1,
      retrievability: c.reps > 0 ? computeCardRetrievability(c, nowMs) : null,
      importanceWeight: concept?.importanceWeight ?? 1,
      isExamUrgent: urgentDocIds.has(c.documentId),
    };
  });

  // Active misconceptions
  const activeMiscRows =
    docIds.length > 0
      ? db
          .select()
          .from(schema.misconceptions)
          .where(
            and(
              inArray(schema.misconceptions.documentId, docIds),
              eq(schema.misconceptions.status, "active")
            )
          )
          .all()
      : [];

  const misconceptionCandidates: TriageMisconceptionCandidate[] = activeMiscRows
    .map((m) => {
      const concept = conceptById.get(m.conceptId);
      if (!concept) return null;
      return {
        id: m.id,
        conceptId: concept.id,
        conceptTitle: concept.title,
        documentId: m.documentId,
        documentTitle: docTitleMap.get(m.documentId) || "",
        unitIndex: concept.unitIndex,
        unitLabel: concept.unitLabel || `#${concept.unitIndex}`,
        patternSummary: m.patternSummary,
        correctModel: m.correctModel,
        severity: m.severity as "low" | "medium" | "high",
        occurrences: m.occurrences,
        isExamUrgent: urgentDocIds.has(m.documentId),
      };
    })
    .filter((x): x is TriageMisconceptionCandidate => x !== null);

  // Transfer candidates (concepts without active misconceptions that benefit from novel transfer check)
  const miscConceptIds = new Set(activeMiscRows.map((m) => m.conceptId));
  const transferCandidates: TriageTransferCandidate[] = conceptRows
    .filter((c) => !miscConceptIds.has(c.id) && c.masteryTier !== "verified")
    .slice(0, 12)
    .map((c) => ({
      conceptId: c.id,
      conceptTitle: c.title,
      documentId: c.documentId,
      documentTitle: docTitleMap.get(c.documentId) || "",
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel || `#${c.unitIndex}`,
      masteryTier: c.masteryTier,
      importanceWeight: c.importanceWeight,
      daysSinceLastUnassisted: c.lastUnassistedAt
        ? Math.max(0, (nowMs - c.lastUnassistedAt) / DAY_MS)
        : 0,
      isExamUrgent: urgentDocIds.has(c.documentId),
    }));

  const policy = getFsrsPolicyConfig();
  const triaged = triageStudySessionItems({
    budgetMinutes: parsed.budgetMinutes,
    learningMode: parsed.learningMode,
    cards: cardCandidates,
    misconceptions: misconceptionCandidates,
    transferCandidates,
    leechThreshold: policy.leechThreshold,
  });

  const interleaved = interleaveSessionPlan(triaged.selected);
  const id = createId("sess");

  const planPayload: StoredPlanPayload = {
    items: interleaved,
    deferredCount: triaged.deferredCount,
    estimatedTotalSeconds: triaged.estimatedTotalSeconds,
  };

  db.insert(schema.studySessions)
    .values({
      id,
      scopeType: parsed.scopeType,
      scopeId,
      learningMode: parsed.learningMode,
      budgetMinutes: parsed.budgetMinutes,
      status: interleaved.length > 0 ? "active" : "completed",
      planJson: JSON.stringify(planPayload),
      progressJson: JSON.stringify({ completedSteps: [] }),
      receiptJson:
        interleaved.length === 0
          ? JSON.stringify({
              completedCount: 0,
              totalPlanned: 0,
              deferredCount: 0,
              activeSeconds: 0,
              verifiedPromotedCount: 0,
              cramReadyPromotedCount: 0,
              misconceptionsResolvedCount: 0,
              leechesRepairedCount: 0,
              sessionKappa: null,
              avgOutcomeScore: null,
              nextRecommendedReviewAt: null,
            } satisfies StudySessionReceipt)
          : null,
      activeSeconds: 0,
      startedAt: nowMs,
      completedAt: interleaved.length === 0 ? nowMs : null,
    })
    .run();

  return { session: getStudySessionById(id), resumed: false };
}

export async function updateStudySession(
  sessionId: string,
  raw: SubmitStudyStepInput,
  nowMs = Date.now()
): Promise<StudySessionState> {
  const state = getStudySessionById(sessionId);
  return executeStudySessionUpdate(state, raw, getStudySessionById, nowMs);
}
