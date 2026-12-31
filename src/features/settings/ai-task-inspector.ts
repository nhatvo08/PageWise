import { embed, generateText } from "ai";
import { z } from "zod";
import {
  createEmbeddingModelFromConfig,
  createLanguageModelFromConfig,
  buildGenerationCallParams,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { getAiFailure } from "@/lib/ai/provider-error";
import { aiTaskRegistry } from "./ai-tasks";
import { redactSecretsInText } from "./ai-routing-types";
import { listAiRequestLogs } from "./diagnostics-service";
import { resolveAiTaskRuntime, runAiTaskWithFallback, type AiTaskContext } from "./ai-task-runtime";

const id = z.string().trim().min(1).max(200);
export const taskRequestSchema = z.object({
  taskId: id.refine((v) => aiTaskRegistry.has(v), "Unknown AI task"),
  documentId: id.optional(),
  courseId: id.optional(),
  locale: z.enum(["vi", "en"]).optional(),
});

export const taskTestSchema = taskRequestSchema
  .extend({
    scope: z.enum(["global", "course", "document"]).optional(),
    scopeId: id.optional(),
    draftOverride: z
      .record(z.string(), z.unknown())
      .refine((v) => JSON.stringify(v).length <= 128000)
      .optional(),
  })
  .refine((v) => !v.scope || v.scope === "global" || !!v.scopeId, "Missing scope ID");

export function inspectAiTask(taskId: string, ctx: AiTaskContext) {
  const r = resolveAiTaskRuntime(taskId, ctx, { skipGovernance: true });
  const cfg = r.config;
  const logs = listAiRequestLogs({ task: taskId, limit: 100 });
  const count = logs.length;
  const telemetry = {
    count,
    avgLatencyMs: Math.round(logs.reduce((n, row) => n + row.latencyMs, 0) / (count || 1)),
    errorRate: logs.filter((l) => l.status === "error").length / (count || 1),
    costUsd: logs.reduce((n, row) => n + (row.estimatedCostUsd ?? 0), 0),
  };
  const effectiveConfig = {
    ...r.override,
    ...cfg?.options,
    providerId: cfg?.id,
    model: cfg?.model,
    temperature: cfg?.temperature,
    maxTokens: cfg?.maxTokens,
    timeoutMs: r.timeoutMs,
    maxRetries: r.maxRetries,
    fallbackChain: r.fallbackProviders.map((b) => b.id),
    taskParams: r.taskParams,
    promptTemplate: r.promptTemplate.raw,
    repairModel: r.repairConfig?.model,
    repairProviderId: r.repairConfig?.id,
    customHeaders: undefined,
    customBody: undefined,
    customQueryParams: undefined,
  };
  const masked: Record<string, Record<string, string>> = {};
  for (const key of ["customHeaders", "customBody", "customQueryParams"] as const) {
    masked[key] = Object.fromEntries(Object.keys(cfg?.options[key] ?? {}).map((k) => [k, "••••"]));
  }
  return {
    effectiveConfig: { ...effectiveConfig, ...masked },
    fieldSources: r.fieldSources,
    supportsVision: cfg ? supportsVisionModel(cfg.providerType, cfg.model, cfg) : null,
    telemetry,
  };
}

export async function testAiTaskConfig(input: AiTaskContext & { taskId: string }) {
  const { taskId, ...ctx } = input;
  const start = Date.now();
  try {
    return await runAiTaskWithFallback(taskId, ctx, async ({ config, runtime, signal, reportUsage }) => {
      const info = { model: config.model, effectiveModel: config.model, providerName: config.name };
      if (runtime.task.kind === "embedding") {
        const model = createEmbeddingModelFromConfig(config);
        if (!model) throw new Error("Missing embedding model");
        const result = await embed({ model, value: "PageWise", abortSignal: signal, maxRetries: 0 });
        reportUsage(result.usage);
        return {
          ...info,
          ok: true,
          latencyMs: Date.now() - start,
          inputTokens: result.usage.tokens,
          outputTokens: 0,
          embeddingDim: result.embedding.length,
          preview: "Vector · " + result.embedding.length,
        };
      }
      const result = await generateText({
        model: createLanguageModelFromConfig(config),
        maxRetries: 0,
        abortSignal: signal,
        ...buildGenerationCallParams(config, { includeThoughts: runtime.includeThoughts }),
        system:
          [config.options.systemPromptPrefix, runtime.promptTemplate.render()].filter(Boolean).join("\n") ||
          undefined,
        prompt: "This is a short connection test. Reply with PageWise OK.",
        maxOutputTokens: Math.min(config.maxTokens, 256),
      });
      reportUsage(result.usage);
      const safe = (value: string) =>
        redactSecretsInText(config.apiKey ? value.replaceAll(config.apiKey, "***") : value, 500);
      return {
        ...info,
        ok: true,
        latencyMs: Date.now() - start,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        reply: safe(result.text),
        preview: safe(result.text),
        reasoningPreview: safe(result.reasoningText ?? ""),
      };
    });
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error:
        getAiFailure(error, ctx.locale)?.message ??
        (ctx.locale === "vi"
          ? "Không thể chạy thử. Kiểm tra nhà cung cấp và mô hình."
          : "Test failed. Check provider and model settings."),
    };
  }
}
