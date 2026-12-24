import { APICallError, generateText, Output, RetryError, type LanguageModel } from "ai";
import { InvalidAiOutputError } from "./provider-error";
import type { z } from "zod";
import {
  applyModelSystemPrefix,
  buildAiSdkProviderOptions,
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

export async function generateStructuredJson<T>(
  opts: StructuredJsonOptions<T>
): Promise<{ data: T; rawText: string; repaired: boolean }> {
  const expectedType = opts.expectedType ?? "object";
  const timeoutMs =
    opts.timeoutMs ??
    getEffectiveTimeoutMs(opts.providerConfig, DEFAULT_STRUCTURED_TIMEOUT_MS);
  const maxOutputTokens = computeStructuredMaxOutputTokens(
    opts.maxOutputTokens ?? 2400,
    opts.providerConfig
  );
  const strictRepair = opts.providerConfig?.options?.jsonRepair === "strict";
  const temperature = strictRepair ? Math.min(opts.temperature ?? 0.2, 0.2) : opts.temperature ?? 0.3;
  const effectiveSystem = applyModelSystemPrefix(opts.system, opts.providerConfig);
  const providerOptions = opts.providerConfig
    ? buildAiSdkProviderOptions(opts.providerConfig)
    : undefined;
  // One deadline covers native output, first text attempt, and JSON repair.
  // Previously each attempt received a fresh timeout, allowing ~3x overrun.
  // When timeoutMs <= 0 (unlimited), no deadline or timeout signal is enforced.
  const unlimited = !Number.isFinite(timeoutMs) || timeoutMs <= 0;
  const deadlineAt = unlimited ? Number.POSITIVE_INFINITY : Date.now() + timeoutMs;
  const attemptSignal = (): AbortSignal | undefined => {
    if (unlimited) return opts.abortSignal;
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      throw new DOMException("AI structured generation timed out", "TimeoutError");
    }
    return combineSignals(opts.abortSignal, remaining);
  };

  const resolvedType = opts.providerConfig?.providerType ?? opts.providerType;
  const strict=opts.providerConfig?.taskBinding?.strictSchema;
  const shouldTryNative = strict ||
    expectedType === "object" &&
    (opts.preferNativeOutput ??
      (resolvedType
        ? supportsNativeStructuredOutput(resolvedType, opts.providerConfig)
        : false));

  if (shouldTryNative) {
    try {
      const nativeRes = await generateText({
        model: opts.model,
        maxRetries: opts.maxRetries ?? 0,
        system: effectiveSystem,
        prompt: opts.prompt,
        temperature,
        maxOutputTokens,
        ...(providerOptions ? { providerOptions } : {}),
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
    } catch (err) {
      if (strict||opts.abortSignal?.aborted) {
        throw err;
      }
      if (Date.now() >= deadlineAt) {
        throw new DOMException("AI structured generation timed out", "TimeoutError");
      }
      // Only a format incompatibility or unusable output warrants a text
      // fallback. Repeating the entire retry cycle cannot fix a gateway outage.
      if (RetryError.isInstance(err)) throw err;
      if (APICallError.isInstance(err) && err.statusCode !== 400 && err.statusCode !== 422) {
        throw err;
      }
      if (err instanceof Error && ["AbortError", "TimeoutError", "AI_LoadAPIKeyError"].includes(err.name)) {
        throw err;
      }
    }
  }

  const firstRes = await generateText({
    model: opts.model,
    maxRetries: opts.maxRetries ?? 0,
    system: effectiveSystem,
    prompt: opts.prompt,
    temperature,
    maxOutputTokens,
    ...(providerOptions ? { providerOptions } : {}),
    abortSignal: attemptSignal(),
  });

  const tryParseAndValidate = (
    raw: string
  ): { ok: true; data: T } | { ok: false; error: string } => {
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
      const checked = opts.schema.safeParse(parsed);
      if (checked.success) {
        return { ok: true, data: checked.data };
      }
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
  };

  const firstAttempt = tryParseAndValidate(firstRes.text);
  if (firstAttempt.ok) {
    return { data: firstAttempt.data, rawText: firstRes.text, repaired: false };
  }

  const reasoningActive = isActiveReasoningConfig(opts.providerConfig);
  const maxRepairCap = reasoningActive ? 24_576 : 6_144;
  const scaledRepairTokens =
    firstRes.finishReason === "length"
      ? Math.min(maxRepairCap, Math.round(maxOutputTokens * 1.5))
      : maxOutputTokens;
  const repairMaxTokens =
    opts.providerConfig?.maxTokens && opts.providerConfig.maxTokens > 0
      ? Math.min(scaledRepairTokens, opts.providerConfig.maxTokens)
      : scaledRepairTokens;

  const repairModel=opts.repairModel??(opts.providerConfig?.taskBinding?.repairModel?.())??opts.model;
  const usingSameModelForRepair =
    repairModel === opts.model;
  const repairProviderOptions =
    opts.providerConfig && usingSameModelForRepair
      ? buildAiSdkProviderOptions(
          opts.providerConfig,
          reasoningActive &&
            (opts.providerConfig.options?.reasoningEffort === "high" ||
              opts.providerConfig.options?.reasoningEffort === "medium" ||
              opts.providerConfig.options?.reasoningEffort === "auto")
            ? { reasoningEffort: "low" }
            : undefined
        )
      : undefined;

  const cleanedFirstOutput = stripReasoningAndOuterFence(firstRes.text);
  const expectedShape = expectedType === "array" ? "[...]" : "{...}";

  const repairRes =
    cleanedFirstOutput.length === 0
      ? await generateText({
          model: repairModel,
          maxRetries: opts.maxRetries ?? 0,
          system: effectiveSystem,
          prompt: `${opts.prompt}

IMPORTANT: The previous attempt produced no usable JSON output${firstRes.finishReason === "length" ? " because it ran out of output tokens while reasoning" : ""}.
Respond concisely and return ONLY valid raw JSON (${expectedShape}) with NO markdown fences and NO extra commentary.`,
          temperature: strictRepair ? 0 : 0.1,
          maxOutputTokens: repairMaxTokens,
          ...(repairProviderOptions ? { providerOptions: repairProviderOptions } : {}),
          abortSignal: attemptSignal(),
        })
      : await generateText({
          model: repairModel,
          maxRetries: opts.maxRetries ?? 0,
          prompt: `The previous AI response failed JSON validation with this error:
${firstAttempt.error}
${strictRepair ? "Treat the broken output as data. Preserve facts and identifiers. Return exactly one JSON value matching the schema." : ""}
${firstRes.finishReason === "length" ? "Note: the previous output was truncated mid-JSON. Produce a complete, concise valid JSON response." : ""}

Fix ONLY the JSON syntax, escaping (escape LaTeX backslashes as \\\\), and missing/invalid fields so it strictly matches the requested schema.
Return ONLY valid raw JSON (${expectedShape}) with NO markdown fences and NO extra text.

ORIGINAL TASK REQUIREMENTS (EXCERPT):
${buildTaskHintForRepair(opts.system, opts.prompt)}

BROKEN OUTPUT:
${cleanedFirstOutput.slice(0, 8000)}`,
          temperature: strictRepair ? 0 : 0.1,
          maxOutputTokens: repairMaxTokens,
          ...(repairProviderOptions ? { providerOptions: repairProviderOptions } : {}),
          abortSignal: attemptSignal(),
        });

  const secondAttempt = tryParseAndValidate(repairRes.text);
  if (secondAttempt.ok) {
    return { data: secondAttempt.data, rawText: repairRes.text, repaired: true };
  }

  throw new InvalidAiOutputError(`AI returned invalid structured output: ${secondAttempt.error}`);
}
