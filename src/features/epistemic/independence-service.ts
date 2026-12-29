import { gte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import type {
  CognitiveIndependenceSummary,
  IndependenceEventKind,
  RecordIndependenceEventInput,
} from "./schemas";
import { recordIndependenceEventSchema } from "./schemas";

const DAY_MS = 86_400_000;

const INDEPENDENT_KINDS = new Set<IndependenceEventKind>([
  "think_first_draft",
  "self_explanation",
  "epistemic_critique",
  "contradiction_resolved",
]);

const OFFLOAD_KINDS = new Set<IndependenceEventKind>([
  "ai_offload",
  "escape_hatch",
]);

export function recordCognitiveIndependenceEvent(
  raw: RecordIndependenceEventInput,
  nowMs = Date.now()
): { id: string; eventKind: IndependenceEventKind; createdAt: number } {
  const input = recordIndependenceEventSchema.parse(raw);
  const db = getDb();
  const id = createId("indep");

  db.insert(schema.cognitiveIndependenceEvents)
    .values({
      id,
      eventKind: input.eventKind,
      surface: input.surface,
      entityId: input.entityId ?? null,
      userChars: input.userChars,
      aiChars: input.aiChars,
      metadataJson: JSON.stringify(input.metadata ?? {}),
      createdAt: nowMs,
    })
    .run();

  return { id, eventKind: input.eventKind, createdAt: nowMs };
}

export function getCognitiveIndependenceSummary(
  windowDays = 14,
  nowMs = Date.now()
): CognitiveIndependenceSummary {
  const db = getDb();
  const cutoff = nowMs - windowDays * DAY_MS;

  const rows = db
    .select()
    .from(schema.cognitiveIndependenceEvents)
    .where(gte(schema.cognitiveIndependenceEvents.createdAt, cutoff))
    .all();

  let independentCount = 0;
  let offloadCount = 0;
  let userCharsSum = 0;
  let userDraftCount = 0;

  for (const r of rows) {
    const kind = r.eventKind as IndependenceEventKind;
    if (INDEPENDENT_KINDS.has(kind)) independentCount += 1;
    else if (OFFLOAD_KINDS.has(kind)) offloadCount += 1;

    if (r.userChars > 0) {
      userCharsSum += r.userChars;
      userDraftCount += 1;
    }
  }

  const total = independentCount + offloadCount;
  const independenceIndex =
    total > 0 ? Math.round((independentCount / total) * 100) : null;

  let status: CognitiveIndependenceSummary["status"] = "insufficient";
  if (total >= 3 && independenceIndex !== null) {
    if (independenceIndex >= 70) status = "independent";
    else if (independenceIndex >= 45) status = "balanced";
    else status = "over_reliant";
  }

  return {
    windowDays,
    independenceIndex,
    status,
    independentEventsCount: independentCount,
    offloadEventsCount: offloadCount,
    totalEventsCount: rows.length,
    avgUserDraftChars:
      userDraftCount > 0 ? Math.round(userCharsSum / userDraftCount) : 0,
  };
}
