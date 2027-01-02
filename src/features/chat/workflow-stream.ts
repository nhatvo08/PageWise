import { auxiliaryModel } from "./task-model";
import { encodeChatTitle } from "./service-helpers";
import { translations } from "@/lib/i18n/translations";
import { getAiFailure } from "@/lib/ai/provider-error";
import { generateText } from "ai";
import { HookConfirmation, isCard, runWorkflow } from "@/features/chat-extensions/server";
import { saveRunCheckpoint } from "./harness";
import { createId } from "@/lib/utils";
import type { StreamRunnerArgs } from "./stream-runner";
import type { ChatMessagePart, ChatStreamEvent, ChatToolInvocationPart, ChatActionCardData } from "./types";

export function configureWorkflow(args: StreamRunnerArgs) {
  if (!args.extensions) return;
  const { engine } = args.extensions;
  engine.prompt = async prompt => (await generateText({
    maxRetries: 0,
    model: auxiliaryModel("chatSubagent",args.model), prompt, abortSignal: args.abortSignal, maxOutputTokens: args.maxOutputTokens,
  })).text;
  engine.tools = engine.tools?.filter(t => {
    const name = t.kind === "mcp" ? t.config.tool : "custom_" + t.slug;
    const allowed = args.turn?.parsed?.enabledTools;
    return !args.permissionPolicy?.deniedTools?.includes(name) && (!allowed || allowed.includes(name) || allowed.includes(t.slug));
  });
  engine.around = async (slug, input, call) => {
    args.abortSignal?.throwIfAborted();
    const spec = engine.tools?.find(t => t.slug === slug);
    const key = spec?.kind === "mcp" ? spec.config.tool : "custom_" + slug;
    const check = await args.turn?.run("before_tool_call", input, key);
    if (check?.blocked) throw new Error(check.blocked);
    if (check?.confirm && !args.permissionPolicy?.alwaysAllowTools?.includes(key))
      throw new HookConfirmation(check.confirm, key, check.value);
    const value = await call(check ? check.value : input);
    if (isCard(value)) return value;
    const result = await args.turn?.run("after_tool_call", value, key);
    if (result?.blocked) throw new Error(result.blocked);
    return result ? result.value : value;
  };
}

export function workflowStream(args: StreamRunnerArgs) {
  const { extensions, turn } = args;
  const parsed = turn?.parsed;
  if (!extensions || !turn || parsed?.command.mode !== "workflow") return null;
  const encoder = new TextEncoder();
  const events = args.streamFormat === "events";
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatStreamEvent) => {
        const data = events ? JSON.stringify(event) + "\n" : event.type === "text-delta" ? event.text : "";
        if (data) controller.enqueue(encoder.encode(data));
      };
      const parts: ChatMessagePart[] = [];
      let running: ChatToolInvocationPart | undefined;
      function finish(error?: string) {
        if (!running) return;
        const { id, toolName, stepIndex, label } = running;
        const status = error ? "error" : "done";
        running.status = status;
        running.summary = error || label;
        emit({ type: "tool-result", id, toolName, stepIndex, status, summary: running.summary });
        running = undefined;
      }
      try {
        emit({ type: "meta", messageId: args.assistantId, userMessageId: args.userMessageId,
          sessionTitle: args.resolvedSessionTitle, model: args.providerCfg.model, providerName: args.providerCfg.name });
        const { generatedFiles, bridge } = extensions.workspace();
        const result = await runWorkflow(parsed.command.steps, parsed.args, {
          ...extensions.engine, workspace: bridge,
          progress(step, index, total) {
            args.abortSignal?.throwIfAborted();
            finish();
            const stepIndex = parts.length;
            const label = (args.locale === "vi" ? "Bước " : "Step ") + index + "/" + total + " · " + step.id;
            const toolName = step.kind === "tool_call" ? "custom_" + step.tool : step.kind;
            const id = createId("wf");
            running = { type: "tool-invocation", id, stepIndex, toolName, label, status: "running" };
            parts.push(running);
            emit({ type: "step-start", stepIndex });
            emit({ type: "tool-call", id, toolName, label, stepIndex });
          },
        });
        finish();
        for (const file of generatedFiles) {
          const part = file as import("./types").ChatGeneratedFilePart;
          parts.push(part);
          emit({ type: "generated-file", part });
        }
        let text = "";
        if (isCard(result)) {
          const part = { type: "action-card", id: createId("act"), status: "pending",
            data: result.__pwActionCard as ChatActionCardData } as const;
          parts.push(part);
          emit({ type: "action-card", part });
        } else {
          const response = await turn.run("after_response", typeof result === "string" ? result : JSON.stringify(result, null, 2));
          text = response.blocked || String(response.value);
          parts.push({ type: "text", text, stepIndex: parts.length });
          emit({ type: "text-delta", text, stepIndex: parts.length - 1 });
        }
        const meta = { model: args.providerCfg.model, providerName: args.providerCfg.name, providerType: args.providerCfg.providerType };
        args.onPersistAssistant({ text, parts, citations: args.finalizeCitations(text), meta });
        emit({ type: "done", messageId: args.assistantId, meta });
      } catch (error) {
        if (error instanceof HookConfirmation && args.sessionId) {
          const runId = args.runId || createId("run");
          const approval = { id: createId("apr"), toolCallId: createId("tc"),
            toolName: error.toolName, label: error.message, riskLevel: "review" as const,
            args: error.input as Record<string,unknown>, stepIndex: parts.length };
          finish();
          saveRunCheckpoint({ id: runId, sessionId: args.sessionId, surface: args.surface,
            assistantMessageId: args.assistantId, status: "paused_for_approval",
            pendingApproval: approval, stepIndex: parts.length });
          parts.push({ type: "approval-prompt", id: approval.id, runId, approval, status: "pending" });
          const meta = { model: args.providerCfg.model, providerName: args.providerCfg.name, providerType: args.providerCfg.providerType };
          args.onPersistAssistant({ text: "", parts, citations: [], meta });
          emit({ type: "approval-required", runId, approval });
          emit({ type: "done", messageId: args.assistantId, meta });
          return;
        }
        const message = getAiFailure(error, args.locale)?.message ?? translations[args.locale].chatInterrupted;
        finish(message);
        args.onCleanupFailedUser();
        emit({ type: "error", message });
      } finally { controller.close(); }
    },
  });
  return new Response(stream, { headers: {
    "Content-Type": events ? "application/x-ndjson; charset=utf-8" : "text/plain; charset=utf-8",
    "X-Pagewise-Message-Id": args.assistantId, "X-Pagewise-Citations": args.compactHeaderCitations,
    "X-Pagewise-Session-Title": encodeChatTitle(args.resolvedSessionTitle),
  } });
}
