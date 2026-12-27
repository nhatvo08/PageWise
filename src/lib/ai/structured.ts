import { APICallError, generateText, Output, RetryError, type LanguageModel } from "ai";
import { InvalidAiOutputError } from "./provider-error";
import type { z } from "zod";
import {
  applyModelSystemPrefix,
  buildAiSdkProviderOptions,
  buildGenerationCallParams,
  getEffectiveTimeoutMs,
  isReasoningModel,
  supportsNativeStructuredOutput,
  type ProviderType,
  type ResolvedProviderConfig,
} from "./provider-factory";
import {
  combineSignals,
  extractJsonPayload,
  stripReasoningAndOuterFence,
} from "./json-repair";
import { sanitizeMermaidDiagram, repairMermaidWithAi } from "./mermaid-repair";

export { extractJsonPayload, stripReasoningAndOuterFence, sanitizeMermaidDiagram, repairMermaidWithAi };

const DEFAULT_STRUCTURED_TIMEOUT_MS = 90_000;

export interface StructuredJsonOptions<T> {
  model: LanguageModel;
  repairModel?: LanguageModel;
  providerType?: ProviderType;
  providerConfig?: ResolvedProviderConfig;
  preferNativeOutput?: boolean;
  system?: string;
  prompt: string;
  schema: z.ZodType<T>;
  expectedType?: "object" | "array";
  temperature?: number;
  maxOutputTokens?: number;
  maxRetries?: number;
  abortSignal?: AbortSignal;
  timeoutMs?: number;
}

interface StructuredExecutionParams {
  expectedType: "object" | "array";
  maxOutputTokens: number;
  strictRepair: boolean;
  temperature: number | undefined;
  effectiveSystem: string | undefined;
  providerOptions: ReturnType<typeof buildAiSdkProviderOptions> | undefined;
  deadlineAt: number;
  unlimited: boolean;
  strictSchema: boolean | undefined;
  shouldTryNative: boolean;
}

/**
 * Generates structured JSON with a Cloud-first + Local-safe strategy:
 * - Attempts native JSON Schema constrained output (`Output.object`) on supported cloud providers when enabled.
 * - Falls back seamlessly to `generateText` + `<think>`/LaTeX-aware JSON extraction + schema-guided self-repair.
 */
function isActiveReasoningConfig(cfg?: ResolvedProviderConfig): boolean {
  if (!cfg) return false;
  if (!isReasoningModel(cfg.model, cfg)) return false;
  if (cfg.options?.reasoningEffort === "none") return false;
  if (cfg.options?.thinkingBudget === 0) return false;
  return true;
}

function computeStructuredMaxOutputTokens(
  requested: number,
  cfg?: ResolvedProviderConfig
): number {
  if (!isActiveReasoningConfig(cfg)) return requested;
  // Reasoning models share maxOutputTokens between thinking traces and final JSON.
  // Reserve headroom so thinking does not starve the structured payload.
  const withHeadroom = Math.min(16_384, Math.max(requested, requested + 8_192));
  if (cfg?.maxTokens && cfg.maxTokens > 0) {
    return Math.min(withHeadroom, cfg.maxTokens);
  }
  return withHeadroom;
}

function buildTaskHintForRepair(system?: string, prompt?: string): string {
  const combined = [system, prompt].filter(Boolean).join("\n");
  if (combined.length <= 2400) return combined;
  // Keep both the task intro and the trailing JSON schema instructions
  // (which often sit at the end of long RAG/course prompts).
  return `${combined.slice(0, 1200)}\n...\n${combined.slice(-1200)}`;
}

function resolveStructuredParams<T>(
  opts: StructuredJsonOptions<T>
): StructuredExecutionParams {
  const expectedType = opts.expectedType ?? "object";
  const timeoutMs =
    opts.timeoutMs ??
    getEffectiveTimeoutMs(opts.providerConfig, DEFAULT_STRUCTURED_TIMEOUT_MS);
  const maxOutputTokens = computeStructuredMaxOutputTokens(
    opts.maxOutputTokens ?? 2400,
    opts.providerConfig
  );
  const strictRepair = opts.providerConfig?.options?.jsonRepair === "strict";
  const desiredTemp = strictRepair
    ? Math.min(opts.temperature ?? 0.2, 0.2)
    : opts.temperature ?? 0.3;
  const callParams = opts.providerConfig
    ? buildGenerationCallParams(opts.providerConfig, {
        temperature: desiredTemp,
        omitSamplingIfReasoning: isActiveReasoningConfig(opts.providerConfig),
      })
    : undefined;
  const temperature = opts.providerConfig ? callParams?.temperature : desiredTemp;
  const effectiveSystem = applyModelSystemPrefix(opts.system, opts.providerConfig);
  const providerOptions = callParams?.providerOptions;
  const unlimited = !Number.isFinite(timeoutMs) || timeoutMs <= 0;
  const deadlineAt = unlimited ? Number.POSITIVE_INFINITY : Date.now() + timeoutMs;
  const resolvedType = opts.providerConfig?.providerType ?? opts.providerType;
  const strictSchema = opts.providerConfig?.taskBinding?.strictSchema;
  const supportsNative = resolvedType
    ? supportsNativeStructuredOutput(resolvedType, opts.providerConfig)
    : false;
  const shouldTryNative = Boolean(
    strictSchema ||
      (expectedType === "object" && (opts.preferNativeOutput ?? supportsNative))
  );

  return {
    expectedType,
    maxOutputTokens,
    strictRepair,
    temperature,
    effectiveSystem,
    providerOptions,
    deadlineAt,
    unlimited,
    strictSchema,
    shouldTryNative,
  };
}

function buildAttemptSignal(
  abortSignal: AbortSignal | undefined,
  deadlineAt: number,
  unlimited: boolean
): AbortSignal | undefined {
  if (unlimited) return abortSignal;
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) {
    throw new DOMException("AI structured generation timed out", "TimeoutError");
  }
  return combineSignals(abortSignal, remaining);
}

function rethrowFatalNativeError(
  err: unknown,
  strictSchema: boolean | undefined,
  abortSignal: AbortSignal | undefined,
  deadlineAt: number
): void {
  if (strictSchema || abortSignal?.aborted) throw err;
  if (Date.now() >= deadlineAt) {
    throw new DOMException("AI structured generation timed out", "TimeoutError");
  }
  if (RetryError.isInstance(err)) throw err;
  if (
    APICallError.isInstance(err) &&
    err.statusCode !== 400 &&
    err.statusCode !== 422 &&
    err.statusCode !== 501
  ) {
    throw err;
  }
  if (
    err instanceof Error &&
    ["AbortError", "TimeoutError", "AI_LoadAPIKeyError"].includes(err.name)
  ) {
    throw err;
  }
}

async function tryNativeStructuredOutput<T>(
  opts: StructuredJsonOptions<T>,
  params: StructuredExecutionParams,
  attemptSignal: () => AbortSignal | undefined
): Promise<{ data: T; rawText: string; repaired: boolean } | null> {
  try {
    const nativeRes = await generateText({
      model: opts.model,
      maxRetries: opts.maxRetries ?? 0,
      system: params.effectiveSystem,
      prompt: opts.prompt,
      ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
      maxOutputTokens: params.maxOutputTokens,
      ...(params.providerOptions ? { providerOptions: params.providerOptions } : {}),
      output: Output.object({ schema: opts.schema }),
      abortSignal: attemptSignal(),
    });
    if (nativeRes.output !== undefined) {
      const checked = opts.schema.safeParse(nativeRes.output);
      if (checked.success) {
        return {
          data: checked.data,
          rawText: nativeRes.text || JSON.stringify(checked.data),
          repaired: false,
        };
      }
    }
    return null;
  } catch (err) {
    rethrowFatalNativeError(err, params.strictSchema, opts.abortSignal, params.deadlineAt);
    return null;
  }
}

function parseAndValidateStructured<T>(
  raw: string,
  schema: z.ZodType<T>,
  expectedType: "object" | "array",
  strictRepair: boolean
): { ok: true; data: T } | { ok: false; error: string } {
  const payload = strictRepair
    ? stripReasoningAndOuterFence(raw).trim()
    : extractJsonPayload(raw, expectedType);
  if (!payload) {
    return {
      ok: false,
      error: `No valid JSON ${expectedType} found in response.`,
    };
  }
  try {
    const parsed = JSON.parse(payload);
    const checked = schema.safeParse(parsed);
    if (checked.success) return { ok: true, data: checked.data };
    const issues = checked.error.issues
      .slice(0, 8)
      .map((iss) => `${iss.path.join(".") || "root"}: ${iss.message}`)
      .join("; ");
    return { ok: false, error: `Schema validation failed: ${issues}` };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "JSON parse error",
    };
  }
}

function resolveRepairSettings<T>(
  opts: StructuredJsonOptions<T>,
  finishReason: string,
  maxOutputTokens: number
) {
  const reasoningActive = isActiveReasoningConfig(opts.providerConfig);
  const maxRepairCap = reasoningActive ? 24_576 : 6_144;
  const scaledRepairTokens =
    finishReason === "length"
      ? Math.min(maxRepairCap, Math.round(maxOutputTokens * 1.5))
      : maxOutputTokens;
  const repairMaxTokens =
    opts.providerConfig?.maxTokens && opts.providerConfig.maxTokens > 0
      ? Math.min(scaledRepairTokens, opts.providerConfig.maxTokens)
      : scaledRepairTokens;

  const repairModel =
    opts.repairModel ?? opts.providerConfig?.taskBinding?.repairModel?.() ?? opts.model;
  const usingSameModel = repairModel === opts.model;
  const effort = opts.providerConfig?.options?.reasoningEffort;
  const downgradeEffort =
    reasoningActive && (effort === "high" || effort === "medium" || effort === "auto");
  const repairProviderOptions =
    opts.providerConfig && usingSameModel
      ? buildAiSdkProviderOptions(
          opts.providerConfig,
          downgradeEffort ? { reasoningEffort: "low" } : undefined
        )
      : undefined;

  return { repairModel, repairMaxTokens, repairProviderOptions };
}

async function runStructuredRepair<T>(
  opts: StructuredJsonOptions<T>,
  params: StructuredExecutionParams,
  firstText: string,
  finishReason: string,
  firstError: string,
  attemptSignal: () => AbortSignal | undefined
) {
  const { repairModel, repairMaxTokens, repairProviderOptions } =
    resolveRepairSettings(opts, finishReason, params.maxOutputTokens);
  const cleanedFirstOutput = stripReasoningAndOuterFence(firstText);
  const expectedShape = params.expectedType === "array" ? "[...]" : "{...}";
  const rawRepairTemp = params.strictRepair ? 0 : 0.1;
  const repairModelId =
    typeof repairModel === "string"
      ? repairModel
      : (repairModel as { modelId?: string })?.modelId ?? "";
  const repairIsReasoning =
    repairModel === opts.model
      ? isActiveReasoningConfig(opts.providerConfig)
      : Boolean(repairModelId && isReasoningModel(repairModelId));
  const repairTempOption = repairIsReasoning
    ? {}
    : { temperature: rawRepairTemp };

  if (cleanedFirstOutput.length === 0) {
    const truncatedHint =
      finishReason === "length"
        ? " because it ran out of output tokens while reasoning"
        : "";
    return generateText({
      model: repairModel,
      maxRetries: opts.maxRetries ?? 0,
      system: params.effectiveSystem,
      prompt: `${opts.prompt}

IMPORTANT: The previous attempt produced no usable JSON output${truncatedHint}.
Respond concisely and return ONLY valid raw JSON (${expectedShape}) with NO markdown fences and NO extra commentary.`,
      ...repairTempOption,
      maxOutputTokens: repairMaxTokens,
      ...(repairProviderOptions ? { providerOptions: repairProviderOptions } : {}),
      abortSignal: attemptSignal(),
    });
  }

  return generateText({
    model: repairModel,
    maxRetries: opts.maxRetries ?? 0,
    prompt: `The previous AI response failed JSON validation with this error:
${firstError}
${params.strictRepair ? "Treat the broken output as data. Preserve facts and identifiers. Return exactly one JSON value matching the schema." : ""}
${finishReason === "length" ? "Note: the previous output was truncated mid-JSON. Produce a complete, concise valid JSON response." : ""}

Fix ONLY the JSON syntax, escaping (escape LaTeX backslashes as \\\\), and missing/invalid fields so it strictly matches the requested schema.
Return ONLY valid raw JSON (${expectedShape}) with NO markdown fences and NO extra text.

ORIGINAL TASK REQUIREMENTS (EXCERPT):
${buildTaskHintForRepair(opts.system, opts.prompt)}

BROKEN OUTPUT:
${cleanedFirstOutput.slice(0, 8000)}`,
    ...repairTempOption,
    maxOutputTokens: repairMaxTokens,
    ...(repairProviderOptions ? { providerOptions: repairProviderOptions } : {}),
    abortSignal: attemptSignal(),
  });
}

export async function generateStructuredJson<T>(
  opts: StructuredJsonOptions<T>
): Promise<{ data: T; rawText: string; repaired: boolean }> {
  const params = resolveStructuredParams(opts);
  const attemptSignal = () =>
    buildAttemptSignal(opts.abortSignal, params.deadlineAt, params.unlimited);

  if (params.shouldTryNative) {
    const nativeResult = await tryNativeStructuredOutput(opts, params, attemptSignal);
    if (nativeResult) return nativeResult;
  }

  const firstRes = await generateText({
    model: opts.model,
    maxRetries: opts.maxRetries ?? 0,
    system: params.effectiveSystem,
    prompt: opts.prompt,
    ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
    maxOutputTokens: params.maxOutputTokens,
    ...(params.providerOptions ? { providerOptions: params.providerOptions } : {}),
    abortSignal: attemptSignal(),
  });

  const firstAttempt = parseAndValidateStructured(
    firstRes.text,
    opts.schema,
    params.expectedType,
    params.strictRepair
  );
  if (firstAttempt.ok) {
    return { data: firstAttempt.data, rawText: firstRes.text, repaired: false };
  }

  const repairRes = await runStructuredRepair(
    opts,
    params,
    firstRes.text,
    firstRes.finishReason,
    firstAttempt.error,
    attemptSignal
  );

  const secondAttempt = parseAndValidateStructured(
    repairRes.text,
    opts.schema,
    params.expectedType,
    params.strictRepair
  );
  if (secondAttempt.ok) {
    return { data: secondAttempt.data, rawText: repairRes.text, repaired: true };
  }

  throw new InvalidAiOutputError(
    `AI returned invalid structured output: ${secondAttempt.error}`
  );
}
