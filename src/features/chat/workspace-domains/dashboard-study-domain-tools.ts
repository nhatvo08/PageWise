import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  buildDailyGuidedSession,
  getDashboardSummary,
} from "@/features/dashboard/server";
import {
  createOrResumeStudySession,
  getStudyLauncherContext,
  getStudySessionById,
} from "@/features/study-session/server";

export interface DashboardStudyToolsOptions {
  locale: "vi" | "en";
  allowWrites?: boolean;
}

export function buildDashboardStudyDomainTools(
  opts: DashboardStudyToolsOptions
): ToolSet {
  const isVi = opts.locale === "vi";
  const allowWrites = opts.allowWrites !== false;

  const readTools: ToolSet = {
    get_dashboard_summary: tool({
      description: isVi
        ? "Đọc báo cáo tổng quan toàn workspace trên Dashboard: KPI học tập, chuỗi ngày (streak), số thẻ đến hạn, tài liệu/ghi chú gần đây, điểm yếu ưu tiên ôn và tiến độ các khóa học."
        : "Inspect the global Dashboard summary: learning KPIs, study streak, due flashcards, recent documents/notes, priority weak spots, and course progress.",
      inputSchema: z.object({}),
      execute: async () => {
        const dash = getDashboardSummary();
        return {
          ok: true,
          summary: isVi
            ? `${dash.kpis.totalDocuments} tài liệu · ${dash.kpis.dueFlashcards} thẻ đến hạn · chuỗi ${dash.kpis.streakDays} ngày`
            : `${dash.kpis.totalDocuments} docs · ${dash.kpis.dueFlashcards} due cards · ${dash.kpis.streakDays}-day streak`,
          kpis: dash.kpis,
          weakSpots: dash.weakSpots.slice(0, 10),
          recentDocuments: dash.recentDocuments.slice(0, 8),
          courses: dash.courses.slice(0, 8),
          recentNotes: dash.recentNotes.slice(0, 6),
        };
      },
    }),

    get_daily_guided_plan: tool({
      description: isVi
        ? "Sinh kế hoạch học hướng dẫn hôm nay dựa trên quỹ thời gian người dùng có (5–90 phút), tự phân bổ thẻ đến hạn, lỗ hổng kiến thức và tài liệu đang đọc."
        : "Build a daily guided study plan for a target time budget (5–90 minutes), balancing due cards, weak spots, and active reading.",
      inputSchema: z.object({
        dailyMinutes: z.number().int().min(5).max(90).optional().default(20),
      }),
      execute: async ({ dailyMinutes }) => {
        const allowed: Array<5 | 10 | 20 | 30> = [5, 10, 20, 30];
        const snapped = allowed.reduce((best, candidate) =>
          Math.abs(candidate - dailyMinutes) < Math.abs(best - dailyMinutes) ? candidate : best
        , 20);
        const plan = buildDailyGuidedSession(snapped, Date.now(), opts.locale);
        return {
          ok: true,
          summary: isVi
            ? `Kế hoạch học ${snapped} phút (${plan.steps.length} chặng)`
            : `${snapped}-min daily study plan (${plan.steps.length} steps)`,
          plan,
        };
      },
    }),

    get_study_launcher_status: tool({
      description: isVi
        ? "Kiểm tra trạng thái trình khởi chạy Phiên học (Study Session): phiên đang mở, tổng thẻ đến hạn/tồn đọng, hiểu nhầm chưa xử lý và danh sách khóa học/tài liệu sẵn sàng."
        : "Inspect Study Session launcher status: active session, due/backlog triage counts, unresolved misconceptions, and available scopes.",
      inputSchema: z.object({
        scopeType: z.enum(["global", "course", "document"]).optional(),
        scopeId: z.string().max(160).optional(),
      }),
      execute: async ({ scopeType, scopeId }) => {
        const ctx = getStudyLauncherContext(scopeType, scopeId ?? null);
        const totalDue = ctx.documents.reduce((sum, d) => sum + d.dueCount, 0);
        return {
          ok: true,
          summary: isVi
            ? `${totalDue} thẻ đến hạn · ${ctx.documents.length} tài liệu · ${ctx.courses.length} khóa học${ctx.activeSession ? " · có phiên đang mở" : ""}`
            : `${totalDue} due cards · ${ctx.documents.length} docs · ${ctx.courses.length} courses${ctx.activeSession ? " · active session" : ""}`,
          totalDue,
          ...ctx,
        };
      },
    }),

    get_study_session_detail: tool({
      description: isVi
        ? "Đọc chi tiết các bước và kết quả của một Phiên học (Study Session) theo ID."
        : "Inspect steps, progress, and receipt of a Study Session by ID.",
      inputSchema: z.object({
        sessionId: z.string().min(1).max(160),
      }),
      execute: async ({ sessionId }) => {
        const session = getStudySessionById(sessionId);
        return {
          ok: true,
          summary: `${session.scopeType} (${session.status}, ${session.completedSteps.length}/${session.items.length})`,
          session,
        };
      },
    }),
  };

  if (!allowWrites) return readTools;

  return {
    ...readTools,
    create_study_session: tool({
      description: isVi
        ? "Tạo mới (hoặc mở lại) một Phiên học có phân loại ưu tiên (Review Triage & Interleaving) theo quỹ thời gian (5–90 phút) cho toàn workspace, một khóa học hoặc một tài liệu."
        : "Create (or resume) a triaged, interleaved Study Session for a time budget (5–90 min) scoped to global, a course, or a document.",
      inputSchema: z.object({
        scopeType: z.enum(["global", "course", "document"]).optional().default("global"),
        scopeId: z.string().max(160).nullable().optional(),
        budgetMinutes: z.number().int().min(5).max(90).optional().default(15),
        learningMode: z.enum(["deep_mastery", "exam_cram"]).optional(),
        forceNew: z.boolean().optional().default(false),
      }),
      execute: async ({ scopeType, scopeId, budgetMinutes, learningMode, forceNew }) => {
        const res = createOrResumeStudySession({
          scopeType,
          scopeId: scopeId ?? null,
          budgetMinutes,
          learningMode,
          forceNew,
        });
        return {
          ok: true,
          resumed: res.resumed,
          sessionId: res.session.id,
          itemCount: res.session.items.length,
          deferredCount: res.session.deferredCount,
          url: `/study?session=${encodeURIComponent(res.session.id)}`,
          summary: isVi
            ? `${res.resumed ? "Mở lại" : "Đã tạo"} phiên học ${res.session.items.length} bước (${budgetMinutes} phút)`
            : `${res.resumed ? "Resumed" : "Created"} ${res.session.items.length}-step study session (${budgetMinutes}m)`,
          session: res.session,
        };
      },
    }),
  };
}
