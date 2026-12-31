import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  resolveToolRiskLevel,
  type ExecutionMode,
  type InteractivePlanProposal,
} from "@/core";
import { createId } from "@/lib/utils";

const PLAN_MODE_META_TOOLS = new Set([
  "submit_execution_plan",
  "ask_user_question",
  "discover_workspace_tools",
  "read_tool_output",
  "update_task_plan",
  "delegate_subagent",
  "delegate_subagents",
]);

/**
 * Physically filters a ToolSet according to the active ExecutionMode.
 * - `ask`: read-only safe tools only (no mutations, no code execution, no proposals).
 * - `plan`: read-only safe tools + planning/clarification tools (`submit_execution_plan`, `ask_user_question`).
 *   All `review` and `dangerous` write tools are physically stripped so the model cannot mutate anything.
 * - `guided` / `autonomous`: full toolset (per-call risk and pattern rules govern execution).
 */
export function applyExecutionModeToolFilter(
  tools: ToolSet,
  mode: ExecutionMode
): ToolSet {
  if (mode === "guided" || mode === "autonomous") {
    return tools;
  }

  const filtered: ToolSet = {};
  for (const [name, def] of Object.entries(tools)) {
    if (mode === "plan" && PLAN_MODE_META_TOOLS.has(name)) {
      filtered[name] = def;
      continue;
    }
    if (mode === "ask" && name === "submit_execution_plan") {
      continue;
    }
    if (resolveToolRiskLevel(name) === "safe") {
      // Also exclude explicit write/mutation sandbox or artifact helpers even if uncategorized
      if (
        /^(?:sandbox_write_|sandbox_edit_|sandbox_delete_|sandbox_run_|create_|update_|delete_|write_|apply_|import_|bulk_|propose_)/.test(
          name
        )
      ) {
        continue;
      }
      filtered[name] = def;
    }
  }
  return filtered;
}

export interface SubmitPlanToolOptions {
  runId: string;
  locale: "vi" | "en";
  onPlanSubmitted: (plan: InteractivePlanProposal) => Promise<void> | void;
}

/**
 * Builds the `submit_execution_plan` tool used in `plan` mode.
 * Submitting a plan pauses the agent run with `pauseKind: "plan_review"` so the user
 * can inspect, revise, or click "Approve & Execute" to transition into Guided/Autonomous execution.
 */
export function buildSubmitExecutionPlanTool(opts: SubmitPlanToolOptions) {
  const isVi = opts.locale === "vi";
  return {
    submit_execution_plan: tool({
      description: isVi
        ? "Đệ trình bản kế hoạch thực thi có cấu trúc để người dùng xem xét và phê duyệt trước khi thực hiện bất kỳ thao tác ghi, chạy code hay thay đổi nào."
        : "Submit a structured execution plan for user review and approval before making any edits, running code, or performing mutations.",
      inputSchema: z.object({
        title: z.string().trim().min(3).max(160),
        summary: z.string().trim().max(800).optional(),
        steps: z
          .array(
            z.object({
              id: z.string().min(1).max(60).optional(),
              title: z.string().trim().min(2).max(200),
              detail: z.string().trim().max(500).optional(),
              owner: z.string().trim().max(60).optional(),
            })
          )
          .min(1)
          .max(12),
      }),
      execute: async ({ title, summary, steps }) => {
        const plan: InteractivePlanProposal = {
          id: createId("plan"),
          runId: opts.runId,
          title,
          summary,
          status: "pending",
          steps: steps.map((s, idx) => ({
            id: s.id || `step_${idx + 1}`,
            title: s.title,
            detail: s.detail,
            owner: s.owner,
            status: "pending",
          })),
        };
        await opts.onPlanSubmitted(plan);
        return {
          ok: true,
          pausedForPlanReview: true,
          planId: plan.id,
          message: isVi
            ? "Kế hoạch đã được gửi tới người dùng để phê duyệt. Dừng tại đây và chờ quyết định."
            : "Plan submitted for user approval. Stop here and wait for approval.",
        };
      },
    }),
  };
}

export function buildExecutionModePromptHint(
  mode: ExecutionMode,
  locale: "vi" | "en"
): string {
  const isVi = locale === "vi";
  if (mode === "ask") {
    return isVi
      ? "[CHẾ ĐỘ HỎI ĐÁP (ASK MODE)]: Chỉ đọc, tra cứu và giải thích. Không thực hiện thay đổi, không chạy lệnh ghi hoặc sửa dữ liệu."
      : "[ASK MODE (READ-ONLY)]: Answer, analyze, and use read-only lookup tools only. Do not mutate files, notes, artifacts, or workspace state.";
  }
  if (mode === "plan") {
    return isVi
      ? "[CHẾ ĐỘ LẬP KẾ HOẠCH (PLAN MODE)]: Tất cả công cụ ghi/thực thi đang bị khóa an toàn. Hãy khảo sát bằng công cụ đọc, dùng `ask_user_question` nếu cần làm rõ yêu cầu, rồi gọi `submit_execution_plan` để trình bày kế hoạch rõ ràng cho người dùng phê duyệt trước khi thực thi."
      : "[PLAN MODE (READ-ONLY LOCKED)]: All write and execution tools are physically locked. Explore with read-only tools, use `ask_user_question` if key requirements are ambiguous, and call `submit_execution_plan` to present a structured plan for user approval before execution.";
  }
  if (mode === "autonomous") {
    return isVi
      ? "[CHẾ ĐỘ TỰ ĐỘNG (AUTONOMOUS MODE)]: Bạn có thể tự thực hiện các bước chỉnh sửa an toàn và chạy mã trong sandbox; chỉ các hành động rủi ro cao hoặc bị giới hạn bởi rule mới cần dừng hỏi duyệt."
      : "[AUTONOMOUS MODE]: Safe write and sandbox execution tools run automatically; only high-risk or policy-gated operations pause for approval.";
  }
  return "";
}
