import { and, desc, eq, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getTodayKey } from "@/lib/utils";
import { computeCardRetrievability } from "@/lib/learning/fsrs";
import { ensureTocFallbackConcepts } from "@/features/concepts/server";
import type { StudySessionReceipt, StudySessionScope } from "./schemas";
import type {
  TriageCardCandidate,
  TriageMisconceptionCandidate,
  TriageTransferCandidate,
} from "./triage";

const DAY_MS = 86_400_000;

export function findActiveScopedSession(
  scopeType: StudySessionScope,
  scopeId: string | null
) {
  const db = getDb();
  return db
    .select()
    .from(schema.studySessions)
    .where(
      and(
        eq(schema.studySessions.status, "active"),
        eq(schema.studySessions.scopeType, scopeType)
      )
    )
    .orderBy(desc(schema.studySessions.startedAt))
    .all()
    .find((r) => (r.scopeId ?? null) === scopeId);
}

export function resolveScopedDocumentsAndUrgency(
  scopeType: StudySessionScope,
  scopeId: string | null,
  nowMs: number
) {
  const db = getDb();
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

  let scopedDocIds: string[] | null = null;
  if (scopeType === "document" && scopeId) {
    scopedDocIds = [scopeId];
  } else if (scopeType === "course" && scopeId) {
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

  return {
    docTitleMap: new Map(allDocs.map((d) => [d.id, d.title])),
    docIds: allDocs.map((d) => d.id),
    urgentDocIds,
  };
}

export function ensureScopedFallbackConcepts(docIds: string[]) {
  if (docIds.length === 0) return;
  const db = getDb();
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

export function loadTriageCandidates(
  docIds: string[],
  docTitleMap: Map<string, string>,
  urgentDocIds: Set<string>,
  nowMs: number
) {
  if (docIds.length === 0) {
    return {
      cardCandidates: [] as TriageCardCandidate[],
      misconceptionCandidates: [] as TriageMisconceptionCandidate[],
      transferCandidates: [] as TriageTransferCandidate[],
    };
  }

  const db = getDb();
  const conceptRows = db
    .select()
    .from(schema.concepts)
    .where(inArray(schema.concepts.documentId, docIds))
    .all();
  const conceptById = new Map(conceptRows.map((c) => [c.id, c]));
  const conceptByDocUnit = new Map<string, typeof schema.concepts.$inferSelect>();
  for (const c of conceptRows) {
    const k = `${c.documentId}:${c.unitIndex}`;
    if (!conceptByDocUnit.has(k)) conceptByDocUnit.set(k, c);
  }

  const dueCards = db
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
    .filter((c) => !(c.buriedUntil && c.buriedUntil > nowMs));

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

  const activeMiscRows = db
    .select()
    .from(schema.misconceptions)
    .where(
      and(
        inArray(schema.misconceptions.documentId, docIds),
        eq(schema.misconceptions.status, "active")
      )
    )
    .all();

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

  return { cardCandidates, misconceptionCandidates, transferCandidates };
}

export function buildEmptySessionReceipt(): StudySessionReceipt {
  return {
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
  };
}
