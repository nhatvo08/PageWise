import type { ToolSet } from "ai";
import { buildWorkspaceSandboxTool } from "../workspace-sandbox-tool";
import { buildFullWorkspaceDomainTools } from "./workspace-orchestrator";
import type { RunCheckpointRecord } from "./run-checkpoint-service";

export interface ApprovedToolExecutionResult {
  executed: boolean;
  ok: boolean;
  toolName: string;
  summary: string;
  output?: unknown;
  error?: string;
  autoResumePrompt?: string;
}

type ExecutableTool = {
  execute?: (input: unknown, opts: { toolCallId: string; messages: unknown[] }) => Promise<unknown>;
};

/**
 * Executes a paused tool call directly after the user approves it via
 * `POST /api/chat/runs/[runId]/resume`, enabling true Pause -> Execute -> Auto-Resume
 * across all Workspace Domain tools and Local Sandbox commands.
 */
export async function executeApprovedCheckpointTool(
  checkpoint: RunCheckpointRecord
): Promise<ApprovedToolExecutionResult | null> {
  const payload = checkpoint.checkpointPayload ?? {};
  const resolved = (payload.resolvedToolCall ?? checkpoint.pendingApproval) as {
    toolCallId?: string;
    toolName?: string;
    args?: Record<string, unknown>;
  } | null;

  const toolName = resolved?.toolName;
  if (!toolName) return null;

  const locale = payload.locale === "en" ? "en" : "vi";
  const projectId = typeof payload.projectId === "string" ? payload.projectId : null;
  const documentId = typeof payload.documentId === "string" ? payload.documentId : undefined;
  const courseId = typeof payload.courseId === "string" ? payload.courseId : undefined;
  const providerId = typeof payload.providerId === "string" ? payload.providerId : undefined;

  const toolset: ToolSet = {
    ...buildFullWorkspaceDomainTools({
      locale,
      documentId,
      courseId,
      providerId,
      allowWrites: true,
    }),
    ...buildWorkspaceSandboxTool({
      sessionId: checkpoint.sessionId,
      projectId,
      locale,
    }),
  };

  const targetTool = toolset[toolName] as ExecutableTool | undefined;
  if (!targetTool || typeof targetTool.execute !== "function") {
    return {
      executed: false,
      ok: true,
      toolName,
      summary:
        locale === "vi"
          ? `Đã duyệt quyền cho công cụ "${toolName}".`
          : `Approved permission for "${toolName}".`,
      autoResumePrompt:
        locale === "vi"
          ? `Tôi đã phê duyệt công cụ \`${toolName}\`. Hãy tiếp tục thực hiện yêu cầu trước đó.`
          : `I have approved \`${toolName}\`. Please continue completing the previous request.`,
    };
  }

  const inputArgs = (payload.toolInput ?? resolved?.args ?? {}) as Record<string, unknown>;
  const toolCallId = resolved?.toolCallId || `approved_${checkpoint.id}`;

  try {
    const output = await targetTool.execute(inputArgs, {
      toolCallId,
      messages: [],
    });
    const outObj =
      output && typeof output === "object" ? (output as Record<string, unknown>) : null;
    const ok = outObj ? outObj.ok !== false : true;
    const summary =
      (outObj && typeof outObj.summary === "string" && outObj.summary) ||
      (outObj && typeof outObj.error === "string" && outObj.error) ||
      (ok
        ? locale === "vi"
          ? `Đã thực thi ${toolName} thành công`
          : `Executed ${toolName} successfully`
        : locale === "vi"
          ? `Thực thi ${toolName} gặp lỗi`
          : `${toolName} execution failed`);

    const compactResult = (() => {
      try {
        return JSON.stringify(output).slice(0, 2400);
      } catch {
        return String(output).slice(0, 1200);
      }
    })();

    const autoResumePrompt =
      locale === "vi"
        ? `Người dùng đã phê duyệt và hệ thống vừa thực thi công cụ \`${toolName}\` với kết quả:\n\`\`\`json\n${compactResult}\n\`\`\`\nHãy dựa vào kết quả thực tế này để tiếp tục hoàn tất yêu cầu trước đó (không gọi lại \`${toolName}\` với cùng tham số).`
        : `The user approved and the system just executed \`${toolName}\` with result:\n\`\`\`json\n${compactResult}\n\`\`\`\nUse this actual result to continue completing the previous request (do not re-call \`${toolName}\` with the same arguments).`;

    return {
      executed: true,
      ok,
      toolName,
      summary,
      output,
      autoResumePrompt,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      executed: true,
      ok: false,
      toolName,
      summary: errMsg.slice(0, 200),
      error: errMsg,
      autoResumePrompt:
        locale === "vi"
          ? `Công cụ \`${toolName}\` đã được duyệt nhưng gặp lỗi khi thực thi: ${errMsg.slice(0, 400)}. Hãy giải thích hoặc đề xuất hướng xử lý.`
          : `Approved tool \`${toolName}\` failed during execution: ${errMsg.slice(0, 400)}. Please diagnose or suggest next steps.`,
    };
  }
}
