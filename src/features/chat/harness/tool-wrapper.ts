import type { ToolSet } from "ai";
import { HookConfirmation } from "@/features/chat-extensions/server";
import type { HarnessLoopState, HarnessMiddleware } from "@/core";
import { DoomLoopGuard, fingerprintToolCall } from "./doom-loop-guard";

const DEFAULT_MAX_TOOL_OUTPUT_CHARS = 48_000;

export interface WrapToolsWithHarnessOptions {
  runHook?: import("@/features/chat-extensions/server").PreparedTurn["run"];
  tools: ToolSet;
  locale: "vi" | "en";
  doomLoopGuard: DoomLoopGuard;
  loopState: HarnessLoopState;
  middlewares?: HarnessMiddleware[];
  maxOutputChars?: number;
  /** Optional hook invoked when a tool output exceeds `maxOutputChars` (used by Phase 2 offload). */
  onOversizedOutput?: (args: {
    toolName: string;
    toolCallId: string;
    rawOutput: unknown;
    serialized: string;
  }) => unknown | undefined;
  /** Optional permission gate invoked before executing a tool (used by Phase 3 Pause/Resume). */
  onPermissionCheck?: (args: {
    confirm?: string;
    toolName: string;
    toolCallId: string;
    input: unknown;
    stepIndex: number;
  }) => Promise<{ allow: boolean; overrideOutput?: unknown }>;
}

function isErrorOutput(output: unknown): boolean {
  return Boolean(
    output &&
      typeof output === "object" &&
      "ok" in output &&
      (output as { ok?: unknown }).ok === false
  );
}

function capOversizedOutput(
  toolName: string,
  toolCallId: string,
  output: unknown,
  maxChars: number,
  onOversizedOutput?: WrapToolsWithHarnessOptions["onOversizedOutput"]
): unknown {
  if (output === null || output === undefined) return output;
  // Never corrupt special PageWise UI payloads (action cards, generated files, task plans)
  if (
    typeof output === "object" &&
    ("__pwActionCard" in output ||
      (toolName === "write_artifact" && "__pwArtifact" in output) ||
      "__pwGeneratedFile" in output ||
      "__pwGeneratedFiles" in output ||
      "__pwTaskPlan" in output)
  ) {
    return output;
  }

  let serialized = "";
  try {
    serialized = typeof output === "string" ? output : JSON.stringify(output);
  } catch {
    return output;
  }
  if (!serialized || serialized.length <= maxChars || toolName === "read_tool_output") return output;

  if (onOversizedOutput) {
    const handled = onOversizedOutput({
      toolName,
      toolCallId,
      rawOutput: output,
      serialized,
    });
    if (handled !== undefined) return handled;
  }

  const head = serialized.slice(0, Math.floor(maxChars * 0.75));
  const tail = serialized.slice(-Math.floor(maxChars * 0.15));
  return {
    ok: !isErrorOutput(output),
    truncated: true,
    originalChars: serialized.length,
    preview: `${head}\n\n...[truncated ${serialized.length - head.length - tail.length} chars to protect context window]...\n\n${tail}`,
  };
}

/**
 * Wraps every executable tool in a `ToolSet` with:
 * 1. Doom-loop protection (blocks repeated identical calls & error bursts)
 * 2. Harness middleware hooks (`beforeTool` / `afterTool`)
 * 3. Optional permission gate (Phase 3 Pause/Resume)
 * 4. Exception containment (converts thrown errors to structured `{ ok: false, error, recoveryHint }`)
 * 5. Oversized output protection (caps or offloads huge payloads)
 */
export function wrapToolsWithHarness(opts: WrapToolsWithHarnessOptions): ToolSet {
  const {
    tools,
    locale,
    doomLoopGuard,
    loopState,
    middlewares = [],
    maxOutputChars = DEFAULT_MAX_TOOL_OUTPUT_CHARS,
    onOversizedOutput,
    onPermissionCheck,
  } = opts;

  const sortedMw = [...middlewares].sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100)
  );
  const wrapped: ToolSet = {};
  const inFlight = new Set<string>();

  type ToolExecOpts = { toolCallId?: string } & object;
  type ExecutableToolDef = ToolSet[string] & {
    execute?: (input: unknown, execOpts: ToolExecOpts) => unknown;
  };

  for (const [toolName, rawTool] of Object.entries(tools)) {
    const toolDef = rawTool as ExecutableToolDef;
    if (!toolDef || typeof toolDef.execute !== "function") {
      // Provider-defined tools (e.g. Google Search) have no local `execute` function
      wrapped[toolName] = rawTool;
      continue;
    }

    const originalExecute = toolDef.execute.bind(toolDef);
    wrapped[toolName] = {
      ...toolDef,
      execute: async (input: unknown, execOpts: ToolExecOpts) => {
        const startedAt = Date.now();
        const toolCallId = String(execOpts?.toolCallId || `tc_${startedAt}`);
        const stepIndex = loopState.stepIndex;

        const originalInput = input;
        const key = fingerprintToolCall(toolName, input);
        if (inFlight.has(key)) {
          return { ok: false, blockedByHarness: true, error: locale === "vi"
            ? "Đang thực thi lệnh giống hệt. Hãy dùng kết quả của lệnh đó."
            : "An identical call is already running. Use its result." };
        }
        inFlight.add(key);
        try {
          // 1. Doom-loop guard check
          const guardCheck = doomLoopGuard.checkBeforeCall(toolName, input, locale);
          if (guardCheck.action === "block") {
            loopState.doomLoopTripped = guardCheck.tripped;
            return {
              ok: false,
              blockedByHarness: true,
              error: guardCheck.reason,
              recoveryHint: guardCheck.recoveryHint,
            };
          }

          // 2. Registered middleware `beforeTool` hooks
          for (const mw of sortedMw) {
            if (!mw.beforeTool) continue;
            const res = await mw.beforeTool({
              toolName,
              toolCallId,
              args: input,
              stepIndex,
              state: loopState,
            });
            if (res?.block) {
              return {
                ok: false,
                blockedByHarness: true,
                error: res.reason || `Tool "${toolName}" was blocked by harness policy.`,
              };
            }
          }

          // 3. Optional permission gate (Phase 3 Pause/Resume)
          const before = await opts.runHook?.("before_tool_call", input, toolName);
          if (before?.blocked || (before?.confirm && !onPermissionCheck))
            return { ok: false, error: before.blocked ?? before.confirm };
          if (before) input = before.value;
          if (onPermissionCheck) {
            const perm = await onPermissionCheck({
              confirm: before?.confirm,
              toolName,
              toolCallId,
              input,
              stepIndex,
            });
            if (!perm.allow) {
              return (
                perm.overrideOutput ?? {
                  ok: false,
                  pausedForApproval: true,
                  error:
                    locale === "vi"
                      ? "Hành động đang chờ người dùng phê duyệt."
                      : "Action is awaiting user approval.",
                }
              );
            }
          }

          // 4. Safe execution with exception containment
          let output: unknown;
          try {
            output = await originalExecute(input, execOpts);
            if (opts.runHook && !(output && typeof output === "object" && "__pwActionCard" in output)) {
              const after = await opts.runHook("after_tool_call", output, toolName);
              output = after.blocked ? { ok: false, error: after.blocked } : after.value;
            }
          } catch (err) {
            if (err instanceof HookConfirmation && onPermissionCheck) {
              const gate = await onPermissionCheck({ toolName: err.toolName, toolCallId, stepIndex,
                input: err.input, confirm: err.message });
              return gate.overrideOutput ?? { ok: false, pausedForApproval: true };
            }
            const msg = err instanceof Error ? err.message : String(err || "Tool execution failed");
            output = {
              ok: false,
              error: msg.slice(0, 400),
              recoveryHint:
                locale === "vi"
                  ? "Kiểm tra lại tham số hoặc thử công cụ khác thay vì gọi lại y hệt."
                  : "Check the arguments or try an alternative tool instead of repeating the exact same call.",
            };
          }

          const durationMs = Date.now() - startedAt;

          // 5. Middleware `afterTool` hooks
          for (const mw of sortedMw) {
            if (!mw.afterTool) continue;
            const transformed = await mw.afterTool({
              toolName,
              toolCallId,
              args: input,
              output,
              durationMs,
              stepIndex,
              state: loopState,
            });
            if (transformed !== undefined) {
              output = transformed;
            }
          }

          // Record the final result after middleware, before reducing its size.
          const ok = !isErrorOutput(output);
          // 6. Oversized output protection
          output = capOversizedOutput(
            toolName,
            toolCallId,
            output,
            maxOutputChars,
            onOversizedOutput
          );

          // 7. Record telemetry & doom-loop state
          doomLoopGuard.recordResult(toolName, originalInput, ok);
          loopState.consecutiveErrors = doomLoopGuard.errorStreak;
          if (doomLoopGuard.isTripped) {
            loopState.doomLoopTripped = true;
          }
          loopState.toolHistory.push({
            toolCallId,
            toolName,
            argsFingerprint: key,
            stepIndex,
            ok,
            durationMs,
          });

          return output;
        } finally {
          inFlight.delete(key);
        }
      },
    };
  }

  return wrapped;
}
