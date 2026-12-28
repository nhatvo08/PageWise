import { tool, type ToolSet } from "ai";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { resolveSetting } from "@/features/settings/server";
import { listConceptEdgesForDocument } from "@/features/concepts/server";
import { collectStudySignals } from "@/lib/ai/study-signals-context";
import {
  parseHighlightSemantics,
  type HighlightColor,
  type HighlightSemanticRole,
} from "@/contracts";

export interface StudySignalsToolsOptions {
  documentId?: string;
  locale: "vi" | "en";
}

export function buildStudySignalsTools(opts: StudySignalsToolsOptions): ToolSet {
  const isVi = opts.locale === "vi";

  return {
    get_semantic_highlights: tool({
      description: isVi
        ? "Đọc các đoạn highlight của người học theo vai trò ngữ nghĩa (confusion = Chưa hiểu/Hồng, exam_focus = Trọng tâm thi/Tím, definition = Định nghĩa/Xanh dương, key_point = Ý chính/Vàng, example = Ví dụ/Xanh lá) và phạm vi mục."
        : "Filter learner highlights by semantic role (confusion, exam_focus, definition, key_point, example) and optional unit index.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        role: z
          .enum(["all", "key_point", "definition", "example", "confusion", "exam_focus"])
          .optional()
          .default("all"),
        unitIndex: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(30).optional().default(12),
      }),
      execute: async ({ documentId, role, unitIndex, limit }) => {
        const targetDocId = documentId ?? opts.documentId;
        if (!targetDocId) return { ok: false, error: "documentId required" };

        const db = getDb();
        const semantics = parseHighlightSemantics(
          resolveSetting("highlightSemanticsJson", { documentId: targetDocId }).value
        );
        const rows = db
          .select()
          .from(schema.highlights)
          .where(eq(schema.highlights.documentId, targetDocId))
          .orderBy(asc(schema.highlights.unitIndex), desc(schema.highlights.updatedAt))
          .all();

        const filtered = rows
          .filter((h) => {
            if (unitIndex && h.unitIndex !== unitIndex) return false;
            const hlRole: HighlightSemanticRole =
              semantics[h.color as HighlightColor]?.role ?? "key_point";
            if (role !== "all" && hlRole !== role) return false;
            return true;
          })
          .slice(0, limit)
          .map((h) => {
            const color = h.color as HighlightColor;
            const sem = semantics[color];
            return {
              id: h.id,
              color,
              role: sem?.role ?? "key_point",
              roleLabel: isVi ? sem?.labelVi : sem?.labelEn,
              unitIndex: h.unitIndex,
              unitLabel: h.unitLabel,
              selectedText: h.selectedText.slice(0, 420),
              note: h.note.slice(0, 300),
            };
          });

        return {
          ok: true,
          count: filtered.length,
          highlights: filtered,
        };
      },
    }),

    get_study_signals: tool({
      description: isVi
        ? "Đọc tín hiệu tự học cục bộ: thẻ FSRS hay quên (Leech), điểm chưa hiểu, trọng tâm thi, hiểu nhầm đang hoạt động và thống kê ôn luyện gần nhất."
        : "Read structured self-study signals: FSRS leech/struggling cards, marked confusions, exam focus highlights, active misconceptions, and recent practice stats.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        currentUnit: z.number().int().min(1).optional(),
      }),
      execute: async ({ documentId, currentUnit }) => {
        const targetDocId = documentId ?? opts.documentId;
        if (!targetDocId) return { ok: false, error: "documentId required" };

        const db = getDb();
        const signals = collectStudySignals(targetDocId, currentUnit);
        const now = Date.now();
        const allCards = db
          .select({
            id: schema.flashcards.id,
            dueAt: schema.flashcards.dueAt,
            lapses: schema.flashcards.lapses,
            isLeech: schema.flashcards.isLeech,
          })
          .from(schema.flashcards)
          .where(eq(schema.flashcards.documentId, targetDocId))
          .all();

        const dueCount = allCards.filter((c) => c.dueAt <= now).length;
        return {
          ok: true,
          cardStats: {
            totalCards: allCards.length,
            dueNow: dueCount,
            leechCount: allCards.filter((c) => c.isLeech === 1 || c.lapses >= 2).length,
          },
          ...signals,
        };
      },
    }),

    get_concept_graph: tool({
      description: isVi
        ? "Đọc đồ thị khái niệm của tài liệu (các khái niệm thủ công/TOC và cạnh liên kết prerequisite, confusable, part_of, transfers_to)."
        : "Read the document's concept graph including manual/TOC concepts and prerequisite/confusable/part_of/transfers_to edges.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        unitIndex: z.number().int().min(1).optional(),
      }),
      execute: async ({ documentId, unitIndex }) => {
        const targetDocId = documentId ?? opts.documentId;
        if (!targetDocId) return { ok: false, error: "documentId required" };

        const db = getDb();
        let concepts = db
          .select({
            id: schema.concepts.id,
            title: schema.concepts.title,
            shortDefinition: schema.concepts.shortDefinition,
            unitIndex: schema.concepts.unitIndex,
            masteryTier: schema.concepts.masteryTier,
            extractionSource: schema.concepts.extractionSource,
          })
          .from(schema.concepts)
          .where(eq(schema.concepts.documentId, targetDocId))
          .orderBy(asc(schema.concepts.unitIndex))
          .all();

        if (unitIndex) {
          concepts = concepts.filter((c) => c.unitIndex === unitIndex);
        }
        const edges = listConceptEdgesForDocument(targetDocId);
        return {
          ok: true,
          concepts: concepts.slice(0, 35),
          edges: edges.slice(0, 40),
        };
      },
    }),
  };
}
