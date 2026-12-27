import type { LearningMode } from "@/contracts";
import { shouldPromptReviewConfidence } from "@/lib/learning/calibration";
import type { StudySessionPlanItem } from "./schemas";

export interface TriageCardCandidate {
  id: string;
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  conceptId: string | null;
  conceptTitle: string;
  front: string;
  back: string;
  cardType: string;
  state: number;
  reps: number;
  lapses: number;
  scheduledDays: number;
  isLeech: boolean;
  retrievability: number | null; // 0..1
  importanceWeight: number;
  isExamUrgent: boolean;
}

export interface TriageMisconceptionCandidate {
  id: string;
  conceptId: string;
  conceptTitle: string;
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  patternSummary: string;
  correctModel: string;
  severity: "low" | "medium" | "high";
  occurrences: number;
  isExamUrgent: boolean;
}

export interface TriageTransferCandidate {
  conceptId: string;
  conceptTitle: string;
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  masteryTier: string;
  importanceWeight: number;
  daysSinceLastUnassisted: number;
  isExamUrgent: boolean;
}

export interface TriageResult {
  selected: StudySessionPlanItem[];
  deferredCount: number;
  divertedLeechCount: number;
  estimatedTotalSeconds: number;
}

const SECONDS_PER_FLASHCARD = 25;
const SECONDS_PER_REPAIR = 90;
const SECONDS_PER_TRANSFER = 75;

/**
 * Peaks in the Golden Forgetting Zone (R in [0.75, 0.90]) where spacing yields
 * maximum stability gain per second invested. Deeply overdue backlog items get
 * moderate weight and are capped at <=20% of budget so review debt never overwhelms.
 */
export function computeForgettingZoneWeight(retrievability: number | null): {
  weight: number;
  isDeepBacklog: boolean;
  isGoldenZone: boolean;
} {
  if (retrievability === null) {
    return { weight: 1.0, isDeepBacklog: false, isGoldenZone: false };
  }
  if (retrievability >= 0.75 && retrievability <= 0.9) {
    return { weight: 1.55, isDeepBacklog: false, isGoldenZone: true };
  }
  if (retrievability >= 0.55 && retrievability < 0.75) {
    return { weight: 1.25, isDeepBacklog: false, isGoldenZone: false };
  }
  if (retrievability < 0.55) {
    return { weight: 0.85, isDeepBacklog: true, isGoldenZone: false };
  }
  return { weight: 0.55, isDeepBacklog: false, isGoldenZone: false };
}

type RetrievalCandidate = StudySessionPlanItem & { isDeepBacklog: boolean };

const SEVERITY_WEIGHT: Record<TriageMisconceptionCandidate["severity"], number> = {
  high: 1.6,
  medium: 1.25,
  low: 1.0,
};

function buildMisconceptionPool(
  misconceptions: TriageMisconceptionCandidate[],
  learningMode: LearningMode
): StudySessionPlanItem[] {
  return misconceptions.map((m) => {
    const sevWeight = SEVERITY_WEIGHT[m.severity];
    const modeBoost = learningMode === "exam_cram" && m.isExamUrgent ? 1.35 : 1.15;
    const occBoost = Math.min(1.4, 1 + (m.occurrences - 1) * 0.15);
    return {
      id: `misc-${m.id}`,
      kind: "misconception_repair",
      estimatedSeconds: SECONDS_PER_REPAIR,
      priorityScore: Number((100 * sevWeight * modeBoost * occBoost).toFixed(2)),
      reasonTag: "misconception",
      documentId: m.documentId,
      documentTitle: m.documentTitle,
      unitIndex: m.unitIndex,
      unitLabel: m.unitLabel,
      conceptId: m.conceptId,
      conceptTitle: m.conceptTitle,
      misconceptionId: m.id,
      patternSummary: m.patternSummary,
      correctModel: m.correctModel,
    };
  });
}

function buildLeechRepairItem(c: TriageCardCandidate): StudySessionPlanItem {
  return {
    id: `leech-${c.id}`,
    kind: "leech_repair",
    estimatedSeconds: SECONDS_PER_REPAIR,
    priorityScore: Number((95 * Math.max(0.8, c.importanceWeight)).toFixed(2)),
    reasonTag: "leech_diverted",
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    conceptId: c.conceptId,
    conceptTitle: c.conceptTitle,
    flashcardId: c.id,
    front: c.front,
    back: c.back,
    cardType: c.cardType,
    lapses: c.lapses,
    patternSummary: c.front.slice(0, 180),
    correctModel: c.back.slice(0, 320),
  };
}

function resolveCardReasonTag(
  zone: { isGoldenZone: boolean; isDeepBacklog: boolean },
  isExamUrgent: boolean
): StudySessionPlanItem["reasonTag"] {
  if (zone.isGoldenZone) return "golden_zone";
  if (zone.isDeepBacklog) return "backlog_recovery";
  return isExamUrgent ? "exam_priority" : "golden_zone";
}

function buildFlashcardItem(
  c: TriageCardCandidate,
  learningMode: LearningMode
): RetrievalCandidate {
  const zone = computeForgettingZoneWeight(c.retrievability);
  const modeBoost = learningMode === "exam_cram" && c.isExamUrgent ? 1.45 : 1.0;
  const centrality = Math.max(0.6, Math.min(2.5, c.importanceWeight));
  return {
    id: `card-${c.id}`,
    kind: "flashcard",
    estimatedSeconds: SECONDS_PER_FLASHCARD,
    priorityScore: Number((70 * zone.weight * modeBoost * centrality).toFixed(2)),
    reasonTag: resolveCardReasonTag(zone, c.isExamUrgent),
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    conceptId: c.conceptId,
    conceptTitle: c.conceptTitle,
    flashcardId: c.id,
    front: c.front,
    back: c.back,
    cardType: c.cardType,
    lapses: c.lapses,
    shouldPromptConfidence: shouldPromptReviewConfidence({
      cardId: c.id,
      state: c.state,
      scheduledDays: c.scheduledDays,
      lapses: c.lapses,
      reps: c.reps,
    }),
    isDeepBacklog: zone.isDeepBacklog,
  };
}

function buildTransferPool(
  candidates: TriageTransferCandidate[],
  learningMode: LearningMode
): StudySessionPlanItem[] {
  const modeBoost = learningMode === "deep_mastery" ? 1.2 : 1.05;
  return candidates.map((t) => {
    const readyBoost =
      learningMode === "exam_cram"
        ? t.daysSinceLastUnassisted >= 1
          ? 1.4
          : 1.0
        : t.daysSinceLastUnassisted >= 6
          ? 1.5
          : 1.0;
    return {
      id: `xfer-${t.conceptId}`,
      kind: "transfer_probe",
      estimatedSeconds: SECONDS_PER_TRANSFER,
      priorityScore: Number(
        (85 * readyBoost * modeBoost * Math.max(0.8, t.importanceWeight)).toFixed(2)
      ),
      reasonTag: "transfer_verify",
      documentId: t.documentId,
      documentTitle: t.documentTitle,
      unitIndex: t.unitIndex,
      unitLabel: t.unitLabel,
      conceptId: t.conceptId,
      conceptTitle: t.conceptTitle,
    };
  });
}

function selectCappedItems(
  pool: StudySessionPlanItem[],
  capSeconds: number,
  budgetSeconds: number,
  usedSeconds: number,
  selected: StudySessionPlanItem[]
): number {
  let poolUsed = 0;
  let totalUsed = usedSeconds;
  for (const item of pool) {
    if (
      (poolUsed + item.estimatedSeconds <= capSeconds || poolUsed === 0) &&
      totalUsed + item.estimatedSeconds <= budgetSeconds
    ) {
      selected.push(item);
      totalUsed += item.estimatedSeconds;
      poolUsed += item.estimatedSeconds;
    }
  }
  return totalUsed;
}

function selectRetrievalItems(
  pool: RetrievalCandidate[],
  budgetSeconds: number,
  maxDeepBacklogSeconds: number,
  usedSeconds: number,
  selected: StudySessionPlanItem[]
): number {
  let totalUsed = usedSeconds;
  let usedDeepBacklogSeconds = 0;
  for (const rawItem of pool) {
    if (totalUsed + rawItem.estimatedSeconds > budgetSeconds) continue;
    if (
      rawItem.isDeepBacklog &&
      usedDeepBacklogSeconds + rawItem.estimatedSeconds > maxDeepBacklogSeconds &&
      selected.length > 0
    ) {
      continue;
    }
    const { isDeepBacklog, ...cleanItem } = rawItem;
    selected.push(cleanItem);
    totalUsed += cleanItem.estimatedSeconds;
    if (isDeepBacklog) usedDeepBacklogSeconds += cleanItem.estimatedSeconds;
  }
  return totalUsed;
}

function pickFallbackItem(
  repairPool: StudySessionPlanItem[],
  transferPool: StudySessionPlanItem[],
  retrievalPool: RetrievalCandidate[]
): StudySessionPlanItem | null {
  const topPriority = repairPool[0] ?? transferPool[0] ?? null;
  if (topPriority) return topPriority;
  if (!retrievalPool[0]) return null;
  const cleanFirst: StudySessionPlanItem & { isDeepBacklog?: boolean } = { ...retrievalPool[0] };
  delete cleanFirst.isDeepBacklog;
  return cleanFirst;
}

/**
 * Pure Anti-Review-Debt Triage Algorithm:
 * - Strictly caps selected items to `budgetMinutes * 60` seconds (always allowing >=1 item if non-empty).
 * - Automatically diverts leech cards (`isLeech` or `lapses >= leechThreshold`) into `leech_repair` diagnostic steps.
 * - Caps deep-backlog recovery items to <=20% of total budget so missed days never produce a wall of anxiety.
 * - Balances retrieval, misconception repair, and novel transfer probes according to `learningMode`.
 */
export function triageStudySessionItems(opts: {
  budgetMinutes: number;
  learningMode: LearningMode;
  cards: TriageCardCandidate[];
  misconceptions: TriageMisconceptionCandidate[];
  transferCandidates: TriageTransferCandidate[];
  leechThreshold?: number;
}): TriageResult {
  const budgetSeconds = Math.max(300, Math.min(5400, opts.budgetMinutes * 60));
  const leechThreshold = opts.leechThreshold ?? 5;
  const maxDeepBacklogSeconds = Math.floor(budgetSeconds * 0.25);

  const repairPool = buildMisconceptionPool(opts.misconceptions, opts.learningMode);
  const retrievalPool: RetrievalCandidate[] = [];
  let divertedLeechCount = 0;

  for (const c of opts.cards) {
    if (c.isLeech || c.lapses >= leechThreshold) {
      divertedLeechCount += 1;
      repairPool.push(buildLeechRepairItem(c));
    } else {
      retrievalPool.push(buildFlashcardItem(c, opts.learningMode));
    }
  }

  const transferPool = buildTransferPool(opts.transferCandidates, opts.learningMode);

  repairPool.sort((a, b) => b.priorityScore - a.priorityScore);
  transferPool.sort((a, b) => b.priorityScore - a.priorityScore);
  retrievalPool.sort((a, b) => b.priorityScore - a.priorityScore);

  const repairCap = Math.floor(
    budgetSeconds * (opts.learningMode === "exam_cram" ? 0.35 : 0.3)
  );
  const transferCap = Math.floor(
    budgetSeconds * (opts.learningMode === "deep_mastery" ? 0.28 : 0.22)
  );

  const selected: StudySessionPlanItem[] = [];
  let usedSeconds = selectCappedItems(
    repairPool,
    repairCap,
    budgetSeconds,
    0,
    selected
  );
  usedSeconds = selectCappedItems(
    transferPool,
    transferCap,
    budgetSeconds,
    usedSeconds,
    selected
  );
  usedSeconds = selectRetrievalItems(
    retrievalPool,
    budgetSeconds,
    maxDeepBacklogSeconds,
    usedSeconds,
    selected
  );

  if (selected.length === 0) {
    const fallback = pickFallbackItem(repairPool, transferPool, retrievalPool);
    if (fallback) {
      selected.push(fallback);
      usedSeconds = fallback.estimatedSeconds;
    }
  }

  const totalCandidates =
    repairPool.length + transferPool.length + retrievalPool.length;
  const deferredCount = Math.max(0, totalCandidates - selected.length);

  return {
    selected,
    deferredCount,
    divertedLeechCount,
    estimatedTotalSeconds: usedSeconds,
  };
}
