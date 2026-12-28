import { and, desc, eq, gte, inArray, or } from "drizzle-orm";
import { contextProviderRegistry } from "@/core";
import { getDb, schema } from "@/db";
import { resolveSetting } from "@/features/settings/server";
import {
  parseHighlightSemantics,
  type HighlightColor,
  type HighlightSemanticRole,
} from "@/contracts";

export const STUDY_SIGNALS_MAX_CHARS = 1800;

export interface StudySignalsInput {
  documentId: string;
  currentUnit?: number;
  locale?: "vi" | "en";
  maxChars?: number;
  ignoreSetting?: boolean;
}

export interface StudySignalsSummary {
  confusions: Array<{ unitIndex: number; unitLabel: string; text: string; note: string }>;
  examFocus: Array<{ unitIndex: number; unitLabel: string; text: string; note: string }>;
  definitions: Array<{ unitIndex: number; unitLabel: string; text: string; note: string }>;
  leechCards: Array<{ id: string; front: string; lapses: number; unitIndex: number }>;
  activeMisconceptions: Array<{ patternSummary: string; severity: string }>;
  weakPrerequisites: Array<{ sourceTitle: string; targetTitle: string; tier: string }>;
}

export function collectStudySignals(
  documentId: string,
  currentUnit?: number
): StudySignalsSummary {
  const db = getDb();
  const rawSemantics = resolveSetting("highlightSemanticsJson", { documentId }).value;
  const semantics = parseHighlightSemantics(rawSemantics);

  const highlights = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, documentId))
    .orderBy(desc(schema.highlights.updatedAt))
    .all();

  const sortCurrentFirst = <T extends { unitIndex: number }>(list: T[]) => {
    if (!currentUnit) return list;
    return [...list].sort((a, b) => {
      const aCur = a.unitIndex === currentUnit ? 0 : 1;
      const bCur = b.unitIndex === currentUnit ? 0 : 1;
      return aCur - bCur;
    });
  };

  const filterByRole = (role: HighlightSemanticRole, limit: number) =>
    sortCurrentFirst(
      highlights.filter(
        (h) => (semantics[h.color as HighlightColor]?.role ?? "key_point") === role
      )
    )
      .slice(0, limit)
      .map((h) => ({
        unitIndex: h.unitIndex,
        unitLabel: h.unitLabel || `#${h.unitIndex}`,
        text: h.selectedText.replace(/\s+/g, " ").trim().slice(0, 140),
        note: h.note.replace(/\s+/g, " ").trim().slice(0, 100),
      }));

  const confusions = filterByRole("confusion", 5);
  const examFocus = filterByRole("exam_focus", 4);
  const definitions = filterByRole("definition", 3);

  const leechCards = db
    .select({
      id: schema.flashcards.id,
      front: schema.flashcards.front,
      lapses: schema.flashcards.lapses,
      unitIndex: schema.flashcards.unitIndex,
    })
    .from(schema.flashcards)
    .where(
      and(
        eq(schema.flashcards.documentId, documentId),
        or(eq(schema.flashcards.isLeech, 1), gte(schema.flashcards.lapses, 2))
      )
    )
    .orderBy(desc(schema.flashcards.lapses))
    .limit(4)
    .all()
    .map((c) => ({
      ...c,
      front: c.front.replace(/\s+/g, " ").trim().slice(0, 120),
    }));

  const activeMisconceptions = db
    .select({
      patternSummary: schema.misconceptions.patternSummary,
      severity: schema.misconceptions.severity,
    })
    .from(schema.misconceptions)
    .where(
      and(
        eq(schema.misconceptions.documentId, documentId),
        eq(schema.misconceptions.status, "active")
      )
    )
    .orderBy(desc(schema.misconceptions.lastSeenAt))
    .limit(4)
    .all();

  const docConcepts = db
    .select({
      id: schema.concepts.id,
      title: schema.concepts.title,
      masteryTier: schema.concepts.masteryTier,
    })
    .from(schema.concepts)
    .where(eq(schema.concepts.documentId, documentId))
    .all();

  const weakPrerequisites: StudySignalsSummary["weakPrerequisites"] = [];
  if (docConcepts.length > 0) {
    const conceptMap = new Map(docConcepts.map((c) => [c.id, c]));
    const conceptIds = docConcepts.map((c) => c.id);
    const prereqEdges = db
      .select()
      .from(schema.conceptEdges)
      .where(
        and(
          eq(schema.conceptEdges.relationType, "prerequisite"),
          inArray(schema.conceptEdges.sourceConceptId, conceptIds)
        )
      )
      .all();

    for (const edge of prereqEdges) {
      const src = conceptMap.get(edge.sourceConceptId);
      const tgt = conceptMap.get(edge.targetConceptId);
      if (!src || !tgt) continue;
      if (src.masteryTier === "fragile" || src.masteryTier === "unseen") {
        weakPrerequisites.push({
          sourceTitle: src.title,
          targetTitle: tgt.title,
          tier: src.masteryTier,
        });
      }
      if (weakPrerequisites.length >= 4) break;
    }
  }

  return {
    confusions,
    examFocus,
    definitions,
    leechCards,
    activeMisconceptions,
    weakPrerequisites,
  };
}

/**
 * Builds a tightly budgeted (<= 1,800 chars) Study Signals prompt block from the learner's
 * non-AI active reading signals so strong AI models immediately address real gaps & priorities.
 */
export function buildStudySignalsContext(input: StudySignalsInput): string {
  const {
    documentId,
    currentUnit,
    locale = "vi",
    maxChars = STUDY_SIGNALS_MAX_CHARS,
    ignoreSetting = false,
  } = input;

  if (!ignoreSetting) {
    const enabled = resolveSetting("injectStudySignalsToAi", { documentId }).value;
    if (enabled === "false") return "";
  }

  const signals = collectStudySignals(documentId, currentUnit);
  const hasAny =
    signals.confusions.length > 0 ||
    signals.examFocus.length > 0 ||
    signals.leechCards.length > 0 ||
    signals.activeMisconceptions.length > 0 ||
    signals.weakPrerequisites.length > 0;

  if (!hasAny) return "";

  const lines: string[] = [];
  lines.push(
    locale === "vi"
      ? "TÍN HIỆU TỰ HỌC CỦA NGƯỜI DÙNG (từ Highlight ngữ nghĩa, FSRS & Đồ thị khái niệm):"
      : "LEARNER STUDY SIGNALS (from Semantic Highlights, FSRS & Concept Graph):"
  );

  if (signals.confusions.length > 0) {
    lines.push(locale === "vi" ? "- Đoạn đánh dấu Chưa hiểu / Cần hỏi:" : "- Marked Confusions / Questions:");
    for (const item of signals.confusions) {
      lines.push(
        `  * [${item.unitLabel}] "${item.text}"${item.note ? ` (Note: ${item.note})` : ""}`
      );
    }
  }

  if (signals.examFocus.length > 0) {
    lines.push(locale === "vi" ? "- Trọng tâm thi:" : "- Exam Focus Highlights:");
    for (const item of signals.examFocus) {
      lines.push(
        `  * [${item.unitLabel}] "${item.text}"${item.note ? ` (${item.note})` : ""}`
      );
    }
  }

  if (signals.leechCards.length > 0) {
    lines.push(locale === "vi" ? "- Thẻ FSRS hay quên (Leech):" : "- Struggling / Leech Flashcards:");
    for (const card of signals.leechCards) {
      lines.push(`  * [U${card.unitIndex}, lapses=${card.lapses}] ${card.front}`);
    }
  }

  if (signals.activeMisconceptions.length > 0) {
    lines.push(locale === "vi" ? "- Hiểu nhầm đang cần sửa:" : "- Active Misconceptions:");
    for (const m of signals.activeMisconceptions) {
      lines.push(`  * (${m.severity}) ${m.patternSummary.slice(0, 120)}`);
    }
  }

  if (signals.weakPrerequisites.length > 0) {
    lines.push(locale === "vi" ? "- Khái niệm tiền đề còn yếu:" : "- Weak Prerequisite Concepts:");
    for (const wp of signals.weakPrerequisites) {
      lines.push(`  * "${wp.sourceTitle}" (${wp.tier}) -> "${wp.targetTitle}"`);
    }
  }

  const raw = `\n\n${lines.join("\n")}`;
  if (raw.length <= maxChars) return raw;
  return `${raw.slice(0, Math.max(0, maxChars - 1))}…`;
}

// Register idempotently into the Core Context Provider Socket
if (!contextProviderRegistry.has("study-signals.context")) {
  contextProviderRegistry.register({
    id: "study-signals.context",
    surfaces: ["reader", "course"],
    order: 25,
    isEnabled: (input) => typeof input.documentId === "string" && input.documentId.length > 0,
    resolve: (input) => {
      const block = buildStudySignalsContext({
        documentId: String(input.documentId),
        currentUnit:
          typeof input.currentUnit === "number" ? input.currentUnit : undefined,
        locale: input.locale === "en" ? "en" : "vi",
      });
      return block || null;
    },
  });
}
