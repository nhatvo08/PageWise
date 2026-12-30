import { type ToolSet } from "ai";
import { bindSandboxLiveContext } from "@/features/sandbox/server";
import {
  buildDiscoverWorkspaceToolsTool,
  buildReadToolOutputTool,
  buildSubAgentTool,
  createHarnessLoopController,
  DIRECT_MUTATION_REVIEW_TOOLS,
  filterSafeSubAgentTools,
  inferExplicitIntentDomains,
  inferIntentDomains,
  resolveInitialActiveToolNames,
  saveRunCheckpoint,
  ToolOutputOffloadStore,
  wrapToolsWithHarness,
} from "./harness";
import { getToolLabel } from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import { evaluateToolPermission, type PendingApprovalItem } from "@/core";
import type { ChatMessagePart, ChatStreamEvent } from "./types";
import type { ContextBudgetSnapshot } from "@/core";
import type { StreamRunnerArgs } from "./stream-runner";

interface PrepareStreamHarnessArgs {
  args: StreamRunnerArgs;
  effectiveRunId: string;
  initialBudget: ContextBudgetSnapshot;
  timelineParts: ChatMessagePart[];
  pendingPostFinishEvents: ChatStreamEvent[];
  emitLiveEvent: (ev: ChatStreamEvent) => void;
}

export function prepareStreamHarness({
  args,
  effectiveRunId,
  initialBudget,
  timelineParts,
  pendingPostFinishEvents,
  emitLiveEvent,
}: PrepareStreamHarnessArgs) {
  const entries = Object.entries(args.tools ?? {});
  bindSandboxLiveContext(args.tools, {
    runId: effectiveRunId,
    abortSignal: args.abortSignal,
    emitLiveCodeExec: ({ toolCallId, language, code, workspaceFiles }) => {
      emitLiveEvent({
        type: "code-exec",
        part: {
          type: "code-execution",
          id: toolCallId,
          language,
          code,
          outcome: "running",
          runId: effectiveRunId,
          toolCallId,
          clientToolPending: true,
          workspaceFiles,
          stepIndex: 0,
        },
      });
    },
  });

  const denied = (name: string) => args.permissionPolicy?.deniedTools?.includes(name);
  // Only local tools can be denied by the execution wrapper.
  const available = Object.fromEntries(entries.filter(([name, tool]) => !denied(name) || tool.execute));
  const hasTools = Object.keys(available).length > 0;
  const offloadStore = new ToolOutputOffloadStore();

  const explicitDomains = inferExplicitIntentDomains({
    userRequest: args.userRequest ?? "",
    disabledDomains: args.permissionPolicy?.disabledDomains,
  });
  const activatedDomains = inferIntentDomains({
    userRequest: args.userRequest ?? "",
    surface: args.surface ?? "standalone",
    disabledDomains: args.permissionPolicy?.disabledDomains,
  });

  const allowed = Object.fromEntries(entries.filter(([name]) => !denied(name)));
  // A provider-only tool set must stay native-only on models that cannot mix
  // native and custom tools. Never expose denied functions to a nested call.
  const hasLocal = Object.values(allowed).some((t) => typeof t.execute === "function");
  const safeTools = filterSafeSubAgentTools(allowed);

  const upsertSubAgentTimeline = (ev: import("@/core").SubAgentProgressEvent) => {
    const stepIndex = ev.stepIndex ?? harnessController.state.stepIndex;
    const part: ChatMessagePart = {
      type: "subagent",
      id: ev.subagentId,
      batchId: ev.batchId,
      role: ev.role,
      status: ev.status,
      summary: ev.summary,
      activeTool: ev.activeTool,
      toolCalls: ev.toolCalls,
      durationMs: ev.durationMs,
      stepIndex,
    };
    const idx = timelineParts.findIndex((p) => p.type === "subagent" && p.id === ev.subagentId);
    if (idx >= 0) timelineParts[idx] = part;
    else timelineParts.push(part);
    emitLiveEvent({ type: "subagent-progress", event: { ...ev, stepIndex } });
  };

  const baseToolsForDiscovery: ToolSet = {
    ...available,
    ...(hasLocal && !denied("read_tool_output")
      ? buildReadToolOutputTool(offloadStore, args.locale)
      : {}),
    ...(hasLocal &&
    args.enableSubAgent &&
    !denied("delegate_subagent") &&
    !denied("delegate_subagents") &&
    Object.keys(safeTools).length
      ? buildSubAgentTool({
          model: args.model,
          availableTools: safeTools,
          locale: args.locale,
          abortSignal: args.abortSignal,
          onProgress: upsertSubAgentTimeline,
        })
      : {}),
  };

  const useDynamicActiveTools = hasLocal && Object.keys(baseToolsForDiscovery).length > 32;
  const initialActiveTools = useDynamicActiveTools
    ? resolveInitialActiveToolNames({
        allTools: {
          ...baseToolsForDiscovery,
          discover_workspace_tools: {} as ToolSet[string],
        },
        activatedDomains,
        explicitDomains,
        maxInitial: args.providerCfg.providerType === "openai-compatible" ? 28 : 38,
      })
    : undefined;

  const harnessController = createHarnessLoopController({
    maxSteps: args.maxSteps,
    hasTools,
    locale: args.locale,
    runId: effectiveRunId,
    contextWindow: args.providerCfg.options?.contextWindow,
    initialActiveTools,
    initialActivatedDomains: activatedDomains,
    onSteeringApplied: (steeringEntries, stepNumber) => {
      for (const entry of steeringEntries) {
        timelineParts.push({
          type: "steering",
          id: entry.id,
          text: entry.text,
          stepIndex: stepNumber,
        });
        emitLiveEvent({
          type: "steering-applied",
          id: entry.id,
          text: entry.text,
          stepIndex: stepNumber,
        });
      }
    },
  });

  const mergedToolsWithOffload: ToolSet | undefined =
    hasTools && args.tools
      ? {
          ...baseToolsForDiscovery,
          ...(hasLocal && !denied("discover_workspace_tools")
            ? buildDiscoverWorkspaceToolsTool({
                allTools: baseToolsForDiscovery,
                locale: args.locale,
                onActivate: (names, domains) =>
                  harnessController.activateTools(names, domains),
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
          onPermissionCheck: async ({ toolName, toolCallId, input, stepIndex, confirm }) => {
            const { decision, riskLevel } = evaluateToolPermission(toolName, args.permissionPolicy);
            const deny = (error: string) => ({ allow: false, overrideOutput: { ok: false, error } });
            if (decision === "deny") {
              return deny(
                args.locale === "vi"
                  ? 'Công cụ "' + toolName + '" đã bị tắt trong chính sách phiên này.'
                  : 'Tool "' + toolName + '" is denied by this session policy.'
              );
            }
            const needsConfirmation =
              confirm && !args.permissionPolicy?.alwaysAllowTools?.includes(toolName);
            const dangerous =
              args.pauseOnDangerousTools && decision === "ask" && riskLevel === "dangerous";
            const guidedDirectMutation =
              args.pauseOnDangerousTools &&
              decision === "ask" &&
              riskLevel === "review" &&
              DIRECT_MUTATION_REVIEW_TOOLS.has(toolName);

            if (!needsConfirmation && !dangerous && !guidedDirectMutation) {
              return { allow: true };
            }
            if (!args.sessionId || !args.pauseOnDangerousTools) {
              return deny(
                confirm ||
                  (args.locale === "vi"
                    ? "Cần phiên để phê duyệt."
                    : "Approval requires an active session.")
              );
            }

            const state = harnessController.state;
            const runId = state.pendingApprovals.length
              ? createId("run")
              : args.runId || createId("run");
            const approval: PendingApprovalItem = {
              id: createId("apr"),
              toolCallId,
              toolName,
              stepIndex,
              riskLevel,
              label: confirm || getToolLabel(toolName, args.locale),
              args:
                input && typeof input === "object"
                  ? (input as Record<string, unknown>)
                  : undefined,
            };
            try {
              saveRunCheckpoint({
                id: runId,
                sessionId: args.sessionId,
                surface: args.surface ?? "reader",
                assistantMessageId: args.assistantId,
                status: "paused_for_approval",
                stepIndex,
                pendingApproval: approval,
                checkpointPayload: {
                  toolName,
                  toolInput: input && typeof input === "object" ? input : {},
                  locale: args.locale,
                  projectId: args.projectId ?? null,
                  documentId: args.documentId,
                  courseId: args.courseId,
                  providerId: args.providerCfg.id,
                },
                contextBudget: initialBudget,
              });
            } catch {
              return deny(
                args.locale === "vi"
                  ? "Không lưu được yêu cầu phê duyệt."
                  : "Could not save the approval request."
              );
            }
            state.pausedForApproval = true;
            state.pendingApprovals.push(approval);
            timelineParts.push({
              type: "approval-prompt",
              id: approval.id,
              runId,
              approval,
              status: "pending",
              stepIndex,
            });
            pendingPostFinishEvents.push({ type: "approval-required", runId, approval });
            return { allow: false };
          },
          onOversizedOutput: ({ toolName, serialized, rawOutput }) => {
            if (denied("read_tool_output")) return undefined;
            const offloaded = offloadStore.store(toolName, serialized);
            return {
              ok: !(
                rawOutput &&
                typeof rawOutput === "object" &&
                "ok" in rawOutput &&
                rawOutput.ok === false
              ),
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
