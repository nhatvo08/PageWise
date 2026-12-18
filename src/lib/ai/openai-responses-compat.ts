const DEFAULT_CODEX_COMPAT_USER_AGENT = "codex_cli_rs/0.178.0";

type JsonRecord = Record<string, unknown>;

function isClientNotAllowedError(responseText: string): boolean {
  return (
    responseText.includes("client_not_allowed") ||
    /仅支持.*(编程|开发)客户端|只能.*(编程|开发)客户端/.test(responseText)
  );
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
 * Some custom Responses gateways only forward `instructions` and silently drop
 * system/developer messages placed inside `input`, require stateless requests,
 * and reject `previous_response_id`. Normalize those fields while keeping the
 * rest of the OpenAI Responses request untouched.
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
      if (!isSystemTextMessage(item)) {
        remainingInput.push(item);
        continue;
      }
      const text = extractMessageText(item.content);
      if (text) systemTexts.push(text);
    }

    if (systemTexts.length > 0) {
      if (remainingInput.length === 0) {
        // The gateway needs at least one non-system input item; degrade a
        // system-only payload to a user message instead of sending empty input.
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

/**
 * Creates a fetch implementation for custom OpenAI Responses endpoints.
 *
 * The AI SDK appends its own suffix to User-Agent, which breaks gateways that
 * compare the first client token against an allowlist. This wrapper writes the
 * selected User-Agent exactly and applies the protocol normalization above.
 */
export function createOpenAiResponsesCompatFetch(
  userAgent?: string
): typeof fetch {
  const resolvedUserAgent =
    userAgent?.trim() || DEFAULT_CODEX_COMPAT_USER_AGENT;

  return async (input, init) => {
    const body =
      typeof init?.body === "string"
        ? rewriteOpenAiResponsesRequestBody(init.body)
        : init?.body;
    const fetchWithUserAgent = (userAgentValue: string) => {
      const headers = new Headers(init?.headers);
      headers.set("user-agent", userAgentValue);
      return globalThis.fetch(input, { ...init, headers, body });
    };

    let response = await fetchWithUserAgent(resolvedUserAgent);
    if (
      response.status === 403 &&
      resolvedUserAgent !== DEFAULT_CODEX_COMPAT_USER_AGENT &&
      typeof body === "string"
    ) {
      let responseText = "";
      try {
        responseText = await response.clone().text();
      } catch {
        responseText = "";
      }
      if (isClientNotAllowedError(responseText)) {
        response = await fetchWithUserAgent(DEFAULT_CODEX_COMPAT_USER_AGENT);
      }
    }
    return response;
  };
}
