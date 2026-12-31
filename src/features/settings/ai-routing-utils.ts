import {
  applyCustomRedactionPatterns,
  type ModelPricingOverride,
} from "./governance-types";

/**
 * Client-safe helpers for AI fallback chains, experimental flags,
 * token cost estimation, and secret redaction.
 */

export function parseAiFallbackChain(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim().slice(0, 120);
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      out.push(trimmed);
      if (out.length >= 10) break;
    }
    return out;
  } catch {
    return [];
  }
}

export interface ExperimentalFlagDescriptor {
  readonly id: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly defaultValue: boolean;
}

export const EXPERIMENTAL_FLAG_CATALOG: readonly ExperimentalFlagDescriptor[] = [
  {
    id: "hybridRerankBeta",
    labelVi: "Hybrid Rerank nâng cao (Beta)",
    labelEn: "Enhanced Hybrid Rerank (Beta)",
    descVi: "Áp dụng xếp hạng chéo ưu tiên nguồn đa dạng khi tìm kiếm liên tài liệu.",
    descEn: "Apply diversity-aware cross-ranking on cross-document queries.",
    defaultValue: false,
  },
  {
    id: "multiDocSynthesis",
    labelVi: "Tổng hợp đa tài liệu nâng cao",
    labelEn: "Advanced Multi-Doc Synthesis",
    descVi: "Cho phép gộp ngữ cảnh lớn hơn khi phân tích nhiều tài liệu cùng lúc.",
    descEn: "Allow expanded context budgeting across multiple sources.",
    defaultValue: true,
  },
  {
    id: "strictJsonRepair",
    labelVi: "Sửa JSON tự động chặt chẽ",
    labelEn: "Strict JSON Repair Pipeline",
    descVi: "Tự động thử khôi phục JSON lỗi cú pháp trước khi fallback báo lỗi.",
    descEn: "Attempt structured JSON syntax repair before failing requests.",
    defaultValue: true,
  },
  {
    id: "promptCaching",
    labelVi: "Gợi ý Prompt Caching",
    labelEn: "Prompt Caching Hints",
    descVi: "Gửi gợi ý cache system prompt cho các provider hỗ trợ (Anthropic/Gemini).",
    descEn: "Attach system prompt cache hints on supported providers.",
    defaultValue: false,
  },
];

export type ExperimentalFlagsMap = Record<string, boolean>;

export function getDefaultExperimentalFlags(): ExperimentalFlagsMap {
  const out: ExperimentalFlagsMap = {};
  for (const flag of EXPERIMENTAL_FLAG_CATALOG) {
    out[flag.id] = flag.defaultValue;
  }
  return out;
}

export function parseExperimentalFlags(raw: string | undefined): ExperimentalFlagsMap {
  const defaults = getDefaultExperimentalFlags();
  if (!raw || !raw.trim()) return defaults;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults;
    const out: ExperimentalFlagsMap = { ...defaults };
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === "boolean") out[key] = val;
    }
    return out;
  } catch {
    return defaults;
  }
}

/** Rough per-1M-token USD pricing table for diagnostics estimation. */
const MODEL_PRICING_PER_1M: ReadonlyArray<{
  match: RegExp;
  input: number;
  output: number;
}> = [
  { match: /gpt-4o-mini|gpt-5-mini|gpt-4\.1-mini/i, input: 0.15, output: 0.6 },
  { match: /gpt-4o|gpt-4\.1|gpt-5(?!-mini)/i, input: 2.5, output: 10.0 },
  { match: /o1-mini|o3-mini|o4-mini/i, input: 1.1, output: 4.4 },
  { match: /gemini-.*flash/i, input: 0.15, output: 0.6 },
  { match: /gemini-.*pro/i, input: 1.25, output: 5.0 },
  { match: /claude-.*haiku/i, input: 0.8, output: 4.0 },
  { match: /claude-.*sonnet/i, input: 3.0, output: 15.0 },
  { match: /claude-.*opus/i, input: 15.0, output: 75.0 },
  { match: /deepseek/i, input: 0.27, output: 1.1 },
];

export function estimateRequestCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  customPricing?: Record<string, ModelPricingOverride>
): number | null {
  if (!model || (inputTokens <= 0 && outputTokens <= 0)) return 0;
  const lower = model.trim().toLowerCase();
  if (customPricing) {
    const exact = customPricing[lower];
    const partialKey = exact
      ? lower
      : Object.keys(customPricing).find((k) => k && lower.includes(k));
    if (partialKey && customPricing[partialKey]) {
      const override = customPricing[partialKey];
      const cost =
        (Math.max(0, inputTokens) / 1_000_000) * override.inputPer1M +
        (Math.max(0, outputTokens) / 1_000_000) * override.outputPer1M;
      return Number(cost.toFixed(6));
    }
  }
  const matched = MODEL_PRICING_PER_1M.find((p) => p.match.test(model));
  if (!matched) return null;
  const cost =
    (Math.max(0, inputTokens) / 1_000_000) * matched.input +
    (Math.max(0, outputTokens) / 1_000_000) * matched.output;
  return Number(cost.toFixed(6));
}

export function redactSecretsInText(
  input: string,
  maxLength = 2000,
  extraPatterns?: readonly string[]
): string {
  if (!input) return "";
  let redacted = input
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, "sk-***REDACTED***")
    .replace(/\bAIza[A-Za-z0-9_-]{20,}\b/g, "AIza***REDACTED***")
    .replace(/\b(Bearer\s+)[A-Za-z0-9._-]{12,}/gi, "$1***REDACTED***")
    .replace(
      /((?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?)[^\s"',&]{8,}/gi,
      "$1***REDACTED***"
    );
  if (extraPatterns && extraPatterns.length > 0) {
    redacted = applyCustomRedactionPatterns(redacted, extraPatterns);
  }
  return redacted.length > maxLength
    ? `${redacted.slice(0, maxLength)}…`
    : redacted;
}
