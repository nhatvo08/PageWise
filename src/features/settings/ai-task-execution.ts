import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { getAiFailure } from "@/lib/ai/provider-error";
import type { ResolvedAiTaskRuntime } from "./ai-task-runtime";
import { recordAiRequestLog, type AiRequestLogStatus } from "./diagnostics-service";

type Tokens = number | { total?: number };
type Usage = { inputTokens?: Tokens; outputTokens?: Tokens; tokens?: number };
const total = (n?: Tokens) => (typeof n === "number" ? n : n?.total);
export function createAiTaskStreamTelemetry(
  runtime: ResolvedAiTaskRuntime,
  meta: { config?: ResolvedProviderConfig; fallback?: boolean; signal?: AbortSignal; cleanup?: () => void } = {},
) {
  const start = Date.now();
  const cfg = meta.config ?? runtime.config;
  const ctx = runtime.context;
  let done = false;
  function log(status: AiRequestLogStatus, usage?: Usage, error?: unknown) {
    if (done) return;
    done = true;
    meta.cleanup?.();
    try {
      recordAiRequestLog({
        task: runtime.task.id,
        providerId: cfg?.id,
        providerName: cfg?.name,
        model: cfg?.model,
        scope: ctx.scope ?? (ctx.documentId ? "document" : ctx.courseId ? "course" : "global"),
        scopeId: ctx.scopeId ?? ctx.documentId ?? ctx.courseId ?? undefined,
        status,
        latencyMs: Date.now() - start,
        inputTokens: total(usage?.inputTokens) ?? usage?.tokens,
        outputTokens: total(usage?.outputTokens),
        errorMessage: error ? (getAiFailure(error, ctx.locale)?.message ?? "AI request failed") : "",
      });
    } catch {
      /* Diagnostics must never interrupt a request. */
    }
  }
  return {
    onFinish: ({ usage, totalUsage }: { usage?: Usage; totalUsage?: Usage }) =>
      log(meta.fallback ? "fallback" : "ok", totalUsage ?? usage),
    onError: ({ error }: { error: unknown }) =>
      log(
        meta.signal?.aborted || ctx.signal?.aborted || getAiFailure(error)?.status === 408 ? "aborted" : "error",
        undefined,
        error,
      ),
  };
}

export interface AiTaskAttempt {
  config: ResolvedProviderConfig;
  runtime: ResolvedAiTaskRuntime;
  signal: AbortSignal;
  abortSignal: AbortSignal;
  reportUsage: (usage: Usage) => void;
  telemetry: ReturnType<typeof createAiTaskStreamTelemetry>;
}

// The SDK wrappers use this same loop for every provider call, including tool
// steps. Never replay a stream after its headers have been handed to a reader.
export async function executeTask<T>(
  runtime: ResolvedAiTaskRuntime,
  executor: (attempt: AiTaskAttempt) => PromiseLike<T>,
  signal?: AbortSignal,
  stream = false,
): Promise<T> {
  if (!runtime.config) throw new Error("No AI provider configured");
  const providers = [runtime.config, ...runtime.fallbackProviders];
  let last: unknown;
  for (const [index, provider] of providers.entries()) {
    const config = { ...provider, taskBinding: undefined };
    for (let retry = 0; retry <= runtime.maxRetries; retry++) {
      const controller = new AbortController();
      const timer =
        runtime.timeoutMs > 0
          ? setTimeout(
              () => controller.abort(new DOMException("AI timeout", "TimeoutError")),
              runtime.timeoutMs,
            )
          : null;
      const telemetry = createAiTaskStreamTelemetry(runtime, {
        config,
        fallback: index > 0,
        signal,
        cleanup: () => {
          if (timer) clearTimeout(timer);
        },
      });
      const combined = AbortSignal.any([controller.signal, ...(signal ? [signal] : [])]);
      let usage: Usage | undefined;
      let rejectAbort: () => void = () => {};
      let opened = false;
      try {
        combined.throwIfAborted();
        const aborted = new Promise<never>((_, reject) => {
          rejectAbort = () => reject(combined.reason);
          combined.addEventListener("abort", rejectAbort, { once: true });
        });
        const result = await Promise.race([
          aborted,
          executor({
            runtime,
            config,
            signal: combined,
            abortSignal: combined,
            reportUsage: (v) => {
              usage = v;
            },
            telemetry,
          }),
        ]);
        opened = stream;
        if (!stream) telemetry.onFinish({ usage: usage ?? (result as { usage?: Usage } | null)?.usage });
        return result;
      } catch (error) {
        last = combined.aborted ? combined.reason : error;
        telemetry.onError({ error: last });
        if (signal?.aborted || !getAiFailure(last)?.temporary) throw last;
      } finally {
        combined.removeEventListener("abort", rejectAbort);
        if (timer) {
          if (!opened) clearTimeout(timer);
          else timer.unref?.();
        }
      }
    }
  }
  throw last;
}
