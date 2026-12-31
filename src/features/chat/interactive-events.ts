import { dispatchOpenSandbox } from "@/features/sandbox";
import { dispatchWorkspaceNavigate } from "./harness-events";
import type { ChatCodeExecutionPart, ChatStreamEvent } from "./types";
import type { StreamAccumulator, StreamEventCallbacks } from "./stream-client";

export function applyInteractiveEvent(
  acc: StreamAccumulator,
  ev: Extract<ChatStreamEvent, { type: "code-exec" | "ui-action" | "question-required" | "plan-proposal" | "client-tool-request" }>,
  callbacks?: StreamEventCallbacks
): void {
  switch (ev.type) {
    case "code-exec": {
      const idx = acc.codeExecs.findIndex((part) => part.id === ev.part.id);
      if (idx >= 0) {
        const nextExecs = [...acc.codeExecs];
        nextExecs[idx] = { ...nextExecs[idx], ...ev.part };
        acc.codeExecs = nextExecs;
        acc.timelineParts = acc.timelineParts.map((p) =>
          p.type === "code-execution" && p.id === ev.part.id ? { ...p, ...ev.part } : p
        );
      } else {
        acc.codeExecs = [...acc.codeExecs, ev.part];
        acc.timelineParts = [...acc.timelineParts, ev.part];
      }
      break;
    }
    case "ui-action":
      if (ev.action.kind === "open_sandbox_preview") {
        dispatchOpenSandbox({
          entryFile: ev.action.entryFile,
          mode: "ide",
          outputTab: "preview",
        });
      } else if (ev.action.kind === "navigate_route") {
        dispatchWorkspaceNavigate({
          route: ev.action.route,
          label: ev.action.label,
        });
      }
      callbacks?.onUiAction?.(ev.action);
      break;
    case "question-required":
      if (!acc.timelineParts.some((p) => p.type === "ask-question" && p.id === ev.prompt.id)) {
        acc.timelineParts = [
          ...acc.timelineParts,
          {
            type: "ask-question",
            id: ev.prompt.id,
            runId: ev.runId,
            prompt: ev.prompt,
            status: "pending",
            stepIndex: acc.currentStepIndex,
          },
        ];
      }
      break;
    case "plan-proposal":
      if (!acc.timelineParts.some((p) => p.type === "plan-proposal" && p.id === ev.plan.id)) {
        acc.timelineParts = [
          ...acc.timelineParts,
          {
            type: "plan-proposal",
            id: ev.plan.id,
            runId: ev.runId,
            plan: ev.plan,
            stepIndex: acc.currentStepIndex,
          },
        ];
      }
      break;
    case "client-tool-request": {
      const exists = acc.timelineParts.some(
        (p) => p.type === "code-execution" && p.toolCallId === ev.toolCallId
      );
      if (!exists) {
        const execPart: ChatCodeExecutionPart = {
          type: "code-execution",
          id: ev.toolCallId,
          language: "python",
          code: ev.code,
          outcome: "running",
          runId: ev.runId,
          toolCallId: ev.toolCallId,
          clientToolPending: true,
          workspaceFiles: ev.workspaceFiles,
          stepIndex: acc.currentStepIndex,
        };
        acc.codeExecs = [...acc.codeExecs, execPart];
        acc.timelineParts = [...acc.timelineParts, execPart];
      }
      break;
    }
  }
}
