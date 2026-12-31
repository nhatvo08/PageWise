import crypto from "crypto";

const CHARS_PER_TOKEN = 3.6;

export interface PromptCacheEnvelope {
  staticPrefix: string;
  dynamicSuffix: string;
  combinedSystem: string;
  staticPrefixHash: string;
  staticPrefixTokens: number;
  dynamicSuffixTokens: number;
  /** Optional provider-specific cache metadata (safe to spread into streamText providerOptions). */
  providerCacheHints?: Record<string, Record<string, unknown>>;
}

function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/**
 * Splits a system prompt into a deterministic Static Cacheable Prefix
 * (core harness instructions, global/project rules, assistant persona, stable tool contract)
 * and a Dynamic Volatile Suffix (current date/mode, active workspace files, RAG, rolling summary).
 *
 * Keeping volatile tokens strictly in the suffix preserves KV prompt-cache prefixes
 * across multi-step agent loops for Anthropic, OpenAI, and Gemini.
 */
export function buildPromptCacheEnvelope(args: {
  staticBlocks: ReadonlyArray<string | undefined | null>;
  dynamicBlocks: ReadonlyArray<string | undefined | null>;
  providerType?: "openai-compatible" | "openai" | "google" | "anthropic";
}): PromptCacheEnvelope {
  const staticPrefix = args.staticBlocks
    .map((b) => (b ?? "").trim())
    .filter(Boolean)
    .join("\n\n");

  const dynamicSuffix = args.dynamicBlocks
    .map((b) => (b ?? "").trim())
    .filter(Boolean)
    .join("\n\n");

  const combinedSystem = [staticPrefix, dynamicSuffix].filter(Boolean).join("\n\n");
  const staticPrefixHash = crypto
    .createHash("sha256")
    .update(staticPrefix || "empty")
    .digest("hex")
    .slice(0, 12);

  const staticPrefixTokens = estimateTokens(staticPrefix);
  const dynamicSuffixTokens = estimateTokens(dynamicSuffix);

  let providerCacheHints: Record<string, Record<string, unknown>> | undefined;
  if (args.providerType === "anthropic" && staticPrefixTokens >= 256) {
    providerCacheHints = {
      anthropic: {
        cacheControl: { type: "ephemeral" },
      },
    };
  }

  return {
    staticPrefix,
    dynamicSuffix,
    combinedSystem,
    staticPrefixHash,
    staticPrefixTokens,
    dynamicSuffixTokens,
    providerCacheHints,
  };
}
