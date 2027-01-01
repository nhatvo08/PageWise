import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  createManualConcept,
  deleteConcept,
  ensureTocFallbackConcepts,
  getConceptDetail,
  getMasteryOverview,
  linkCourseConcepts,
  recordMisconception,
  updateConcept,
  updateMisconceptionStatus,
} from "@/features/concepts/server";

export interface ConceptsDomainToolsOptions {
  locale: "vi" | "en";
  documentId?: string;
  courseId?: string;
  allowWrites?: boolean;
}

function buildConceptReadTools(opts: ConceptsDomainToolsOptions, isVi: boolean): ToolSet {
  return {
    get_mastery_overview: tool({
      description: isVi
        ? "Đọc tổng quan mô hình người học & đồ thị khái niệm: mức thành thạo (verified/cram_ready/practicing/fragile/unseen), calibration κ, điểm mù ảo tưởng hiểu biết và danh sách hiểu nhầm (misconceptions) đang hoạt động."
        : "Inspect learner concept mastery graph: mastery tiers, calibration κ, illusion-of-fluency alerts, and active misconceptions across the workspace, a course, or a document.",
      inputSchema: z.object({
        documentId: z.string().max(160).optional(),
        courseId: z.string().max(160).optional(),
        tier: z.enum(["unseen", "fragile", "practicing", "cram_ready", "verified"]).optional(),
      }),
      execute: async ({ documentId, courseId, tier }) => {
        const overview = getMasteryOverview({
          documentId: documentId ?? opts.documentId,
          courseId: courseId ?? opts.courseId,
          tier,
        });
        return {
          ok: true,
          summary: isVi
            ? `${overview.totalConcepts} khái niệm (${overview.tierCounts.verified} verified, ${overview.tierCounts.fragile} yếu, ${overview.activeMisconceptionsCount} hiểu nhầm)`
            : `${overview.totalConcepts} concept(s) (${overview.tierCounts.verified} verified, ${overview.tierCounts.fragile} fragile, ${overview.activeMisconceptionsCount} misconceptions)`,
          totalConcepts: overview.totalConcepts,
          tierCounts: overview.tierCounts,
          avgCalibrationKappa: overview.avgCalibrationKappa,
          overconfidentConceptsCount: overview.overconfidentConceptsCount,
          activeMisconceptions: overview.activeMisconceptions.slice(0, 15),
          concepts: overview.concepts.slice(0, 35).map((c) => ({
            id: c.id, title: c.title, documentId: c.documentId, masteryTier: c.masteryTier,
            scaffoldLevel: c.scaffoldLevel, retrievability: Number(c.retrievabilityCache.toFixed(2)),
            unitIndex: c.unitIndex,
          })),
        };
      },
    }),

    get_concept_detail: tool({
      description: isVi
        ? "Xem chi tiết một khái niệm: định nghĩa ngắn, khái niệm tiên quyết/phụ thuộc, lịch sử bằng chứng truy hồi và lỗi sai liên quan."
        : "Inspect a specific concept in detail: definition, prerequisite/dependent edges, retrieval evidence history, and related misconceptions.",
      inputSchema: z.object({ conceptId: z.string().min(1).max(160) }),
      execute: async ({ conceptId }) => {
        const detail = getConceptDetail(conceptId);
        return {
          ok: true, summary: detail.concept.title, concept: detail.concept,
          edges: detail.edges, misconceptions: detail.misconceptions,
          recentEvidence: detail.recentEvidence.slice(0, 12),
        };
      },
    }),
  };
}

function buildConceptCoreWriteTools(opts: ConceptsDomainToolsOptions, isVi: boolean): ToolSet {
  return {
    create_concept: tool({
      description: isVi
        ? "Tạo mới một khái niệm (Concept) gắn với tài liệu trong đồ thị Mastery."
        : "Create a new Concept attached to a document in the Mastery graph.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        title: z.string().trim().min(1).max(160),
        shortDefinition: z.string().max(600).optional(),
        unitIndex: z.number().int().min(1).optional(),
        unitLabel: z.string().max(120).optional(),
      }),
      execute: async ({ documentId, title, shortDefinition, unitIndex, unitLabel }) => {
        const targetDocId = documentId ?? opts.documentId;
        if (!targetDocId) return { ok: false, error: "documentId is required to create a concept." };
        const created = createManualConcept({
          documentId: targetDocId, title, shortDefinition: shortDefinition ?? "",
          unitIndex: unitIndex ?? 1, unitLabel: unitLabel ?? "",
        });
        return {
          ok: true, concept: created,
          summary: isVi ? `Đã tạo khái niệm "${created.title}"` : `Created concept "${created.title}"`,
        };
      },
    }),

    update_concept: tool({
      description: isVi
        ? "Cập nhật tiêu đề, định nghĩa hoặc vị trí trang của một khái niệm."
        : "Update a concept's title, definition, or unit index.",
      inputSchema: z.object({
        conceptId: z.string().min(1).max(160),
        title: z.string().trim().min(1).max(160).optional(),
        shortDefinition: z.string().max(600).optional(),
        unitIndex: z.number().int().min(1).optional(),
        unitLabel: z.string().max(120).optional(),
      }),
      execute: async ({ conceptId, ...patch }) => {
        const updated = updateConcept(conceptId, patch);
        return {
          ok: true, concept: updated,
          summary: isVi ? `Đã cập nhật khái niệm "${updated.title}"` : `Updated concept "${updated.title}"`,
        };
      },
    }),

    seed_concepts_from_toc: tool({
      description: isVi
        ? "Khởi tạo nhanh danh sách khái niệm từ mục lục (TOC) của tài liệu mà không tốn token AI."
        : "Seed initial concepts offline directly from a document's table of contents (TOC).",
      inputSchema: z.object({ documentId: z.string().min(1).max(160).optional() }),
      execute: async ({ documentId }) => {
        const targetDocId = documentId ?? opts.documentId;
        if (!targetDocId) return { ok: false, error: "documentId is required." };
        const seeded = ensureTocFallbackConcepts(targetDocId);
        return {
          ok: true, createdCount: seeded.length,
          summary: isVi
            ? `Đã khởi tạo ${seeded.length} khái niệm từ mục lục`
            : `Seeded ${seeded.length} concept(s) from TOC`,
        };
      },
    }),

    delete_concept: tool({
      description: isVi
        ? "Xóa vĩnh viễn một khái niệm khỏi đồ thị Mastery (yêu cầu người dùng phê duyệt)."
        : "Permanently delete a concept from the Mastery graph (requires explicit user approval).",
      inputSchema: z.object({ conceptId: z.string().min(1).max(160) }),
      execute: async ({ conceptId }) => {
        deleteConcept(conceptId);
        return {
          ok: true, conceptId,
          summary: isVi ? `Đã xóa khái niệm ${conceptId}` : `Deleted concept ${conceptId}`,
        };
      },
    }),
  };
}

function buildConceptRelationWriteTools(opts: ConceptsDomainToolsOptions, isVi: boolean): ToolSet {
  return {
    record_misconception: tool({
      description: isVi
        ? "Ghi nhận một lỗi hiểu nhầm (misconception) cụ thể của người học cho một khái niệm để theo dõi và sửa triệt để."
        : "Record a specific learner misconception on a concept so PageWise tracks and remediates it.",
      inputSchema: z.object({
        conceptId: z.string().min(1).max(160),
        documentId: z.string().max(160).optional(),
        description: z.string().trim().min(3).max(400),
        learnerBelief: z.string().max(600).optional(),
        correctModel: z.string().max(600).optional(),
        severity: z.enum(["low", "medium", "high"]).optional().default("medium"),
      }),
      execute: async ({ conceptId, documentId, description, learnerBelief, correctModel, severity }) => {
        const targetDocId = documentId ?? opts.documentId;
        if (!targetDocId) return { ok: false, error: "documentId is required." };
        const res = recordMisconception({
          conceptId, documentId: targetDocId, sourceType: "chat",
          patternSummary: description, learnerBelief: learnerBelief ?? "",
          correctModel: correctModel ?? "", severity: severity ?? "medium",
        });
        return {
          ok: true, misconceptionId: res.id,
          summary: isVi ? "Đã ghi nhận hiểu nhầm mới" : "Recorded misconception",
        };
      },
    }),

    resolve_misconception: tool({
      description: isVi
        ? "Đánh dấu một hiểu nhầm (misconception) đã được người học khắc phục (resolved), đang kiểm chứng (probing) hoặc mở lại (active)."
        : "Mark a misconception as resolved, probing, or active.",
      inputSchema: z.object({
        misconceptionId: z.string().min(1).max(160),
        status: z.enum(["resolved", "probing", "active"]).optional().default("resolved"),
      }),
      execute: async ({ misconceptionId, status }) => {
        updateMisconceptionStatus(misconceptionId, status);
        return {
          ok: true, misconceptionId, status,
          summary: isVi ? `Đã chuyển trạng thái hiểu nhầm → ${status}` : `Marked misconception as ${status}`,
        };
      },
    }),

    link_course_concepts: tool({
      description: isVi
        ? "Liên kết tự động các khái niệm trùng lặp/liên quan xuyên suốt nhiều tài liệu trong một Khóa học."
        : "Automatically link related/overlapping concepts across documents inside a Course.",
      inputSchema: z.object({ courseId: z.string().min(1).max(160).optional() }),
      execute: async ({ courseId }) => {
        const target = courseId ?? opts.courseId;
        if (!target) return { ok: false, error: "courseId is required." };
        const res = linkCourseConcepts(target);
        return {
          ok: true, ...res,
          summary: isVi
            ? `Đã liên kết ${res.linkedCount} khái niệm (${res.canonicalGroups} nhóm)`
            : `Linked ${res.linkedCount} concept(s) into ${res.canonicalGroups} group(s)`,
        };
      },
    }),
  };
}

export function buildConceptsDomainTools(opts: ConceptsDomainToolsOptions): ToolSet {
  const isVi = opts.locale === "vi";
  const allowWrites = opts.allowWrites !== false;
  const readTools = buildConceptReadTools(opts, isVi);
  if (!allowWrites) return readTools;
  return {
    ...readTools,
    ...buildConceptCoreWriteTools(opts, isVi),
    ...buildConceptRelationWriteTools(opts, isVi),
  };
}
