import { type ToolSet } from "ai";
import { bindSandboxLiveContext } from "@/features/sandbox/server";
import {
  applyExecutionModeToolFilter,
  buildAskUserQuestionTool,
  buildDiscoverWorkspaceToolsTool,
  buildReadToolOutputTool,
  buildStatefulSubagentTools,
  buildSubAgentTool,
  buildSubmitExecutionPlanTool,
  createHarnessLoopController,
  filterSafeSubAgentTools,
  inferExplicitIntentDomains,
  inferIntentDomains,
  resolveInitialActiveToolNames,
  ToolOutputOffloadStore,
  wrapToolsWithHarness,
} from "./harness";
import {
  evaluateHarnessPermissionGate,
  pauseRunForPlanReview,
  pauseRunForQuestion,
  type HarnessPauseContext,
} from "./prepareStreamHarnessHelpers";
import { resolveExecutionMode, type ContextBudgetSnapshot } from "@/core";
import { hasInteractiveQuestionSkillToken } from "./skill-tokens";
import type { ChatMessagePart, ChatStreamEvent } from "./types";
import type { StreamRunnerArgs } from "./stream-runner";

interface PrepareStreamHarnessArgs {
  args: StreamRunnerArgs;
  effectiveRunId: string;
  initialBudget: ContextBudgetSnapshot;
  timelineParts: ChatMessagePart[];
  pendingPostFinishEvents: ChatStreamEvent[];
  emitLiveEvent: (ev: ChatStreamEvent) => void;
}

function prepareHarnessTools({ args, effectiveRunId, emitLiveEvent }: PrepareStreamHarnessArgs) {
  const executionMode = resolveExecutionMode(args.permissionPolicy);
  const rawEntries = Object.entries(args.tools ?? {});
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
  const unfilteredAvailable = Object.fromEntries(
    rawEntries.filter(([name, tool]) => !denied(name) || tool.execute)
  );
  const interactiveQuestionSkillRequested = hasInteractiveQuestionSkillToken(
    args.userRequest ?? ""
  );
  // Physically strip mutating tools in `ask` and `plan` modes
  const available = applyExecutionModeToolFilter(unfilteredAvailable, executionMode);
  const canAttachAskQuestion =
    Boolean(args.sessionId) &&
    Boolean(args.pauseOnDangerousTools) &&
    !denied("ask_user_question");
  const hasTools =
    Object.keys(available).length > 0 ||
    executionMode === "plan" ||
    (interactiveQuestionSkillRequested && canAttachAskQuestion);

  const offloadStore = new ToolOutputOffloadStore();
  if (args.initialOffloadedEntries?.length) {
    offloadStore.importEntries(args.initialOffloadedEntries);
  }

  const explicitDomains = inferExplicitIntentDomains({
    userRequest: args.userRequest ?? "",
    disabledDomains: args.permissionPolicy?.disabledDomains,
  });
  const activatedDomains = inferIntentDomains({
    userRequest: args.userRequest ?? "",
    surface: args.surface ?? "standalone",
    disabledDomains: args.permissionPolicy?.disabledDomains,
  });

  const allowed = Object.fromEntries(
    Object.entries(available).filter(([name]) => !denied(name))
  );
  const hasLocal =
    Object.values(allowed).some((t) => typeof t.execute === "function") ||
    executionMode === "plan" ||
    (interactiveQuestionSkillRequested && canAttachAskQuestion);
  const safeTools = filterSafeSubAgentTools(allowed);
  return {
    executionMode, hasLocal, hasTools, available, safeTools, denied, offloadStore, explicitDomains, activatedDomains,
  };
}

function buildDiscoveryTools(
  { args, effectiveRunId }: PrepareStreamHarnessArgs,
  { executionMode, hasLocal, available, safeTools, denied, offloadStore }: ReturnType<typeof prepareHarnessTools>,
  pauseCtxRef: { current: HarnessPauseContext | null },
  upsertSubAgentTimeline: (ev: import("@/core").SubAgentProgressEvent) => void
): ToolSet {
  return {
    ...available,
    ...(hasLocal && !denied("read_tool_output")
      ? buildReadToolOutputTool(offloadStore, args.locale)
      : {}),
    ...(hasLocal &&
    args.sessionId &&
    args.pauseOnDangerousTools &&
    !denied("ask_user_question")
      ? buildAskUserQuestionTool({
          runId: args.runId || effectiveRunId,
          locale: args.locale,
          onQuestionPaused: (prompt) => {
            if (pauseCtxRef.current) pauseRunForQuestion(pauseCtxRef.current, prompt);
          },
        })
      : {}),
    ...(executionMode === "plan" &&
    args.sessionId &&
    args.pauseOnDangerousTools &&
    !denied("submit_execution_plan")
      ? buildSubmitExecutionPlanTool({
          runId: args.runId || effectiveRunId,
          locale: args.locale,
          onPlanSubmitted: (plan) => {
            if (pauseCtxRef.current) pauseRunForPlanReview(pauseCtxRef.current, plan);
          },
        })
      : {}),
    ...(hasLocal &&
    args.enableSubAgent &&
    args.sessionId &&
    !denied("invoke_subagent")
      ? buildStatefulSubagentTools({
          model: args.model,
          availableTools: safeTools,
          locale: args.locale,
          sessionId: args.sessionId,
          projectId: args.projectId ?? null,
          parentRunId: args.runId || effectiveRunId,
          abortSignal: args.abortSignal,
          onProgress: upsertSubAgentTimeline,
        })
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
}

export function prepareStreamHarness(input: PrepareStreamHarnessArgs) {
  const { args, effectiveRunId, initialBudget, timelineParts, pendingPostFinishEvents, emitLiveEvent } = input;
  const prepared = prepareHarnessTools(input);
  const { executionMode, hasLocal, hasTools, denied, offloadStore, explicitDomains, activatedDomains } = prepared;

  // Lazy holder initialized once harnessController exists
  const pauseCtxRef: { current: HarnessPauseContext | null } = { current: null };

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

  const baseToolsForDiscovery = buildDiscoveryTools(input, prepared, pauseCtxRef, upsertSubAgentTimeline);

  const useDynamicActiveTools = hasLocal && Object.keys(baseToolsForDiscovery).length > 32;
  const computedInitialActive = useDynamicActiveTools
    ? resolveInitialActiveToolNames({
        allTools: {
          ...baseToolsForDiscovery,
          discover_workspace_tools: {} as ToolSet[string],
        },
        activatedDomains,
        explicitDomains,
        priorityTools: [
          ...(args.initialDynamicActiveTools ?? []),
          "ask_user_question",
          "invoke_subagent",
          "message_subagent",
          "list_subagents",
          ...(executionMode === "plan" ? ["submit_execution_plan"] : []),
        ],
        maxInitial: args.providerCfg.providerType === "openai-compatible" ? 28 : 38,
      })
    : undefined;

  const harnessController = createHarnessLoopController({
    maxSteps: args.maxSteps,
    hasTools,
    locale: args.locale,
    runId: effectiveRunId,
    contextWindow: args.providerCfg.options?.contextWindow,
    offloadStore,
    initialActiveTools: computedInitialActive,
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

  pauseCtxRef.current = {
    args,
    effectiveRunId,
    initialBudget,
    harnessController,
    offloadStore,
    timelineParts,
    pendingPostFinishEvents,
    emitLiveEvent,
  };

  const mergedToolsWithOffload: ToolSet | undefined = hasTools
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
          onPermissionCheck: (call) =>
            evaluateHarnessPermissionGate(pauseCtxRef.current!, call),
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
