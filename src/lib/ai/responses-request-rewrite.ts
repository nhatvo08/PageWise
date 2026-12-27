import { isRecord, type JsonRecord } from "./responses-payload-compat";

const DEFAULT_RESPONSES_INSTRUCTIONS = "You are a helpful assistant.";

const CODEX_INCOMPATIBLE_OPTIONAL_PARAMS = [
  "max_output_tokens",
  "max_tokens",
  "max_completion_tokens",
  "temperature",
  "top_p",
  "frequency_penalty",
  "presence_penalty",
  "seed",
  "stop",
  "metadata",
  "user",
  "truncation",
  "service_tier",
  "prompt_cache_retention",
  "safety_identifier",
] as const;

export function isOpaqueUpstreamBadRequest(responseText: string): boolean {
  const lower = responseText.toLowerCase();
  if (
    lower.includes("invalid_api_key") ||
    lower.includes("invalid api key") ||
    lower.includes("model_not_found") ||
    lower.includes("does not exist") ||
    lower.includes("context_length_exceeded") ||
    lower.includes("insufficient_quota") ||
    lower.includes("rate_limit")
  ) {
    return false;
  }
  return (
    lower.includes("upstream request failed") ||
    lower.includes("upstream_error") ||
    lower.includes("bad_response_status_code") ||
    lower.includes("upstream error") ||
    lower.includes("unsupported parameter") ||
    lower.includes("unknown parameter") ||
    lower.includes("invalid parameter") ||
    lower.includes("extra inputs are not permitted") ||
    lower.trim().length === 0
  );
}

export function stripCodexIncompatibleParams(rawBody: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const next: JsonRecord = { ...parsed };
  let removed = false;
  for (const key of CODEX_INCOMPATIBLE_OPTIONAL_PARAMS) {
    if (key in next) {
      delete next[key];
      removed = true;
    }
  }
  return removed ? JSON.stringify(next) : null;
}

/**
 * Strips Responses reasoning-extension fields (`include` such as
 * `reasoning.encrypted_content` and `reasoning.summary`) that some custom
 * Codex/sub2api relays reject with HTTP 400.
 */
export function stripResponsesReasoningExtras(rawBody: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const next: JsonRecord = { ...parsed };
  let changed = false;
  if ("include" in next) {
    delete next.include;
    changed = true;
  }
  if (isRecord(next.reasoning) && "summary" in next.reasoning) {
    const reasoningCopy: JsonRecord = { ...next.reasoning };
    delete reasoningCopy.summary;
    if (Object.keys(reasoningCopy).length === 0) {
      delete next.reasoning;
    } else {
      next.reasoning = reasoningCopy;
    }
    changed = true;
  }
  return changed ? JSON.stringify(next) : null;
}

function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (isRecord(part) && typeof part.text === "string") return part.text;
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

function isSystemTextMessage(item: unknown): item is JsonRecord {
  if (!isRecord(item)) return false;
  const type = item.type;
  if (type !== undefined && type !== "message") return false;
  return (
    (item.role === "system" || item.role === "developer") &&
    item.content !== undefined
  );
}

/**
 * Normalizes custom OpenAI Responses requests: removes `previous_response_id`
 * and stateless-incompatible `item_reference` items, enforces `store: false`,
 * and hoists system/developer messages into non-empty `instructions`.
 */
export function rewriteOpenAiResponsesRequestBody(rawBody: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return rawBody;
  }
  if (!isRecord(parsed)) return rawBody;

  const body: JsonRecord = { ...parsed };
  delete body.previous_response_id;
  body.store = false;

  if (Array.isArray(body.input)) {
    const systemTexts: string[] = [];
    const remainingInput: unknown[] = [];

    for (const item of body.input) {
      if (isRecord(item) && item.type === "item_reference") continue;
      if (!isSystemTextMessage(item)) {
        remainingInput.push(item);
        continue;
      }
      const text = extractMessageText(item.content);
      if (text) systemTexts.push(text);
    }

    if (systemTexts.length > 0) {
      if (remainingInput.length === 0) {
        body.input = [
          {
            role: "user",
            content: systemTexts.map((text) => ({
              type: "input_text",
              text,
            })),
          },
        ];
      } else {
        body.input = remainingInput;
        const existingInstructions =
          typeof body.instructions === "string" ? body.instructions.trim() : "";
        body.instructions = [existingInstructions, ...systemTexts]
          .filter(Boolean)
          .join("\n\n");
      }
    } else {
      body.input = remainingInput;
    }
  }

  if (
    typeof body.instructions !== "string" ||
    body.instructions.trim().length === 0
  ) {
    body.instructions = DEFAULT_RESPONSES_INSTRUCTIONS;
  }

  return JSON.stringify(body);
}

export function getCaseInsensitiveHeader(
  headers: Record<string, string>,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return undefined;
}
