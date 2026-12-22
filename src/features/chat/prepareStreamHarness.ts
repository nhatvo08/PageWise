import { type ToolSet } from "ai";
import {
  buildReadToolOutputTool, buildSubAgentTool, createHarnessLoopController, saveRunCheckpoint,
  ToolOutputOffloadStore, wrapToolsWithHarness,
} from "./harness";
import { getToolLabel } from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import { evaluateToolPermission, type PendingApprovalItem } from "@/core";
import type { ChatMessagePart, ChatStreamEvent } from "./types";
import type { ContextBudgetSnapshot } from "@/core";
import type { StreamRunnerArgs } from "./stream-runner";

interface PrepareStreamHarnessArgs {
  args: StreamRunnerArgs;
  initialBudget: ContextBudgetSnapshot;
  timelineParts: ChatMessagePart[];
  pendingPostFinishEvents: ChatStreamEvent[];
}

export function prepareStreamHarness({ args, initialBudget, timelineParts, pendingPostFinishEvents }: PrepareStreamHarnessArgs) {
  const hasTools = Boolean(args.tools && Object.keys(args.tools).length > 0);
  const offloadStore = new ToolOutputOffloadStore();
  const harnessController = createHarnessLoopController({
    maxSteps: args.maxSteps,
    hasTools,
    locale: args.locale,
  });
  const mergedToolsWithOffload: ToolSet | undefined =
    hasTools && args.tools
      ? {
          ...args.tools,
          ...buildReadToolOutputTool(offloadStore, args.locale),
          ...(args.enableSubAgent
            ? buildSubAgentTool({
                model: args.model,
                availableTools: args.tools,
                locale: args.locale,
                abortSignal: args.abortSignal,
              })
            : {}),
        }
      : undefined;
  const harnessTools =
    hasTools && mergedToolsWithOffload
      ? wrapToolsWithHarness({
          tools: mergedToolsWithOffload,
          locale: args.locale,
          doomLoopGuard: harnessController.doomLoopGuard,
          loopState: harnessController.state,
          middlewares: harnessController.middlewares,
          runHook: args.turn?.run,
          maxOutputChars: offloadStore.threshold,
          onPermissionCheck:
            args.pauseOnDangerousTools && args.sessionId
              ? async ({ toolName, toolCallId, input, stepIndex, confirm }) => {
                  const { decision, riskLevel } = evaluateToolPermission(
                    toolName,
                    args.permissionPolicy
                  );
                  if (decision === "deny") {
                    return {
                      allow: false,
                      overrideOutput: {
                        ok: false,
                        error:
                          args.locale === "vi"
                            ? `Công cụ "${toolName}" đã bị tắt trong chính sách phiên này.`
                            : `Tool "${toolName}" is denied by this session's policy.`,
                      },
                    };
                  }
                  if ((confirm && !args.permissionPolicy?.alwaysAllowTools?.includes(toolName)) ||
                      (decision === "ask" && riskLevel === "dangerous")) {
                    // Concurrent tool requests need distinct decision records.
                    const effectiveRunId = harnessController.state.pendingApprovals.length
                      ? createId("run")
                      : args.runId || createId("run");
                    const approval: PendingApprovalItem = {
                      id: createId("apr"),
                      toolCallId,
                      toolName,
                      label: confirm || getToolLabel(toolName, args.locale),
                      riskLevel,
                      args:
                        input && typeof input === "object"
                          ? (input as Record<string, unknown>)
                          : undefined,
                      stepIndex,
                    };
                    harnessController.state.pausedForApproval = true;
                    harnessController.state.pendingApprovals.push(approval);
                    try {
                      saveRunCheckpoint({
                        id: effectiveRunId,
                        sessionId: args.sessionId!,
                        surface: args.surface ?? "reader",
                        assistantMessageId: args.assistantId,
                        status: "paused_for_approval",
                        stepIndex,
                        pendingApproval: approval,
                        contextBudget: initialBudget,
                      });
                    } catch {
                      // Non-fatal in mock/unit environments without session row
                    }
                    timelineParts.push({
                      type: "approval-prompt",
                      id: approval.id,
                      runId: effectiveRunId,
                      approval,
                      status: "pending",
                      stepIndex,
                    });
                    pendingPostFinishEvents.push({
                      type: "approval-required",
                      runId: effectiveRunId,
                      approval,
                    });
                    return { allow: false };
                  }
                  return { allow: true };
                }
              : undefined,
          onOversizedOutput: ({ toolName, serialized }) => {
            const offloaded = offloadStore.store(toolName, serialized);
            return {
              ok: true,
              offloaded: true,
              offloadedId: offloaded.offloadedId,
              totalChars: offloaded.totalChars,
              preview: offloaded.preview,
            };
          },
        })
      : undefined;

  return { hasTools, harnessTools, harnessController, offloadStore };
}
