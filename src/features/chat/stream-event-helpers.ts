import type {
  ChatActionCardPart,
  ChatCodeExecutionPart,
  ChatMessagePart,
  ChatToolInvocationPart,
  ChatWebSource,
} from "./types";
import { TOOL_LABELS_EN, TOOL_LABELS_VI } from "./tool-labels";

export function getToolLabel(toolName: string, locale: "vi" | "en"): string {
  const dict = locale === "vi" ? TOOL_LABELS_VI : TOOL_LABELS_EN;
  return dict[toolName] || toolName;
}

export function summarizeToolOutput(
  toolName: string,
  output: unknown,
  locale: "vi" | "en"
): string {
  if (!output || typeof output !== "object") {
    return typeof output === "string" ? output.slice(0, 140) : "";
  }
  const obj = output as Record<string, unknown>;
  if (typeof obj.summary === "string" && obj.summary.trim()) {
    return obj.summary.slice(0, 160);
  }
  if (typeof obj.error === "string" && obj.error.trim()) {
    return obj.error.slice(0, 160);
  }
  if (toolName === "fetch_web_url" && typeof obj.title === "string") {
    return obj.title.slice(0, 140);
  }
  if (Array.isArray(obj.hits)) {
    return locale === "vi"
      ? `Tìm thấy ${obj.hits.length} kết quả`
      : `Found ${obj.hits.length} matches`;
  }
  if (Array.isArray(obj.units)) {
    return locale === "vi"
      ? `Đã đọc ${obj.units.length} trang/mục`
      : `Read ${obj.units.length} unit(s)`;
  }
  return locale === "vi" ? "Hoàn tất" : "Completed";
}

export function tryExtractCodeExecution(
  toolName: string,
  input: unknown,
  output: unknown,
  id: string
): ChatCodeExecutionPart | null {
  const isCodeTool = isCodeExecutionTool(toolName, output);
  if (!isCodeTool) return null;

  const inObj = (input && typeof input === "object" ? input : {}) as Record<
    string,
    unknown
  >;
  const outObj = (output && typeof output === "object" ? output : {}) as Record<
    string,
    unknown
  >;

  const code =
    (typeof inObj.code === "string" && inObj.code) ||
    (typeof inObj.command === "string" && inObj.command) ||
    (typeof outObj.code === "string" && outObj.code) ||
    "";
  const stdout =
    (typeof outObj.stdout === "string" && outObj.stdout) ||
    (typeof outObj.output === "string" && outObj.output) ||
    (Array.isArray(outObj.outputs)
      ? outObj.outputs
          .map((item) => {
            if (typeof item === "string") return item;
            if (item && typeof item === "object" && "logs" in item) {
              return String((item as { logs?: unknown }).logs ?? "");
            }
            return JSON.stringify(item);
          })
          .filter(Boolean)
          .join("\n")
      : "");
  const stderr =
    (typeof outObj.stderr === "string" && outObj.stderr) ||
    (typeof outObj.error === "string" && outObj.error) ||
    "";

  if (!code && !stdout && !stderr) return null;

  const rawImages = Array.isArray(outObj.images)
    ? (outObj.images as Array<{ name?: unknown; dataUrl?: unknown }>)
        .filter(
          (img) =>
            img &&
            typeof img.name === "string" &&
            typeof img.dataUrl === "string"
        )
        .map((img) => ({ name: String(img.name), dataUrl: String(img.dataUrl) }))
    : undefined;

  return {
    type: "code-execution",
    id,
    language: executionLanguage(toolName, inObj, outObj),
    code,
    stdout: stdout || undefined,
    stderr: stderr || undefined,
    outcome:
      outObj.outcome === "ok"
        ? "ok"
        : outObj.outcome === "error" || outObj.outcome === "timeout"
          ? "error"
          : outObj.ok === true
            ? "ok"
            : stderr
              ? "error"
              : "ok",
    clientToolPending: false,
    ...(rawImages && rawImages.length > 0 ? { images: rawImages } : {}),
  };
}

export function formatToolOutputPreview(output: unknown): string | undefined {
  if (!output) return undefined;
  if (typeof output === "string") {
    const trimmed = output.trim();
    return trimmed ? trimmed.slice(0, 420) : undefined;
  }
  if (typeof output !== "object") return undefined;
  const obj = output as Record<string, unknown>;
  if (typeof obj.error === "string" && obj.error.trim()) {
    return obj.error.trim().slice(0, 420);
  }
  if (Array.isArray(obj.hits) && obj.hits.length > 0) {
    const lines = obj.hits.slice(0, 4).map((h) => {
      if (!h || typeof h !== "object") return String(h);
      const rec = h as Record<string, unknown>;
      const title =
        typeof rec.title === "string"
          ? rec.title
          : typeof rec.unitLabel === "string"
            ? rec.unitLabel
            : "";
      const snip =
        typeof rec.snippet === "string"
          ? rec.snippet
          : typeof rec.content === "string"
            ? rec.content
            : "";
      return [title, snip.slice(0, 110)].filter(Boolean).join(" — ");
    });
    return lines.join("\n").slice(0, 420);
  }
  if (Array.isArray(obj.units) && obj.units.length > 0) {
    const lines = obj.units.slice(0, 3).map((u) => {
      if (!u || typeof u !== "object") return String(u);
      const rec = u as Record<string, unknown>;
      const label =
        typeof rec.unitLabel === "string" ? rec.unitLabel : `Unit ${rec.unitIndex ?? ""}`;
      const text = typeof rec.text === "string" ? rec.text.slice(0, 120) : "";
      return `${label}: ${text}`;
    });
    return lines.join("\n").slice(0, 420);
  }
  if (typeof obj.content === "string" && obj.content.trim()) {
    return obj.content.trim().slice(0, 360);
  }
  return undefined;
}

export function buildFinalParts(state: {
  timelineParts: ChatMessagePart[];
  reasoningText: string;
  reasoningDurationMs?: number;
  toolParts: ChatToolInvocationPart[];
  codeParts: ChatCodeExecutionPart[];
  sources: ChatWebSource[];
  searchQueries: string[];
  actionCards: ChatActionCardPart[];
}): ChatMessagePart[] {
  if (state.timelineParts.length > 0) {
    const out: ChatMessagePart[] = state.timelineParts.map((part) => {
      if (
        part.type === "reasoning" &&
        part.durationMs === undefined &&
        state.reasoningDurationMs !== undefined
      ) {
        return { ...part, durationMs: state.reasoningDurationMs };
      }
      return part;
    });
    const existingToolIds = new Set(
      out.filter((p) => p.type === "tool-invocation").map((p) => p.id)
    );
    for (const t of state.toolParts) {
      if (!existingToolIds.has(t.id)) out.push(t);
    }
    const existingCodeIds = new Set(
      out.filter((p) => p.type === "code-execution").map((p) => p.id)
    );
    for (const c of state.codeParts) {
      if (!existingCodeIds.has(c.id)) out.push(c);
    }
    if (state.sources.length > 0 || state.searchQueries.length > 0) {
      out.push({
        type: "sources",
        sources: state.sources,
        searchQueries:
          state.searchQueries.length > 0 ? state.searchQueries : undefined,
      });
    }
    const existingCardIds = new Set(
      out.filter((p) => p.type === "action-card").map((p) => p.id)
    );
    for (const a of state.actionCards) {
      if (!existingCardIds.has(a.id)) out.push(a);
    }
    return out;
  }

  const parts: ChatMessagePart[] = [];
  if (state.reasoningText.trim()) {
    parts.push({
      type: "reasoning",
      text: state.reasoningText.trim(),
      durationMs: state.reasoningDurationMs,
    });
  }
  for (const t of state.toolParts) parts.push(t);
  for (const c of state.codeParts) parts.push(c);
  if (state.sources.length > 0 || state.searchQueries.length > 0) {
    parts.push({
      type: "sources",
      sources: state.sources,
      searchQueries:
        state.searchQueries.length > 0 ? state.searchQueries : undefined,
    });
  }
  for (const a of state.actionCards) parts.push(a);
  return parts;
}

function isCodeExecutionTool(toolName: string, output: unknown) {
  const isCodeTool =
    toolName === "code_execution" ||
    toolName === "code_interpreter" ||
    toolName === "run_workspace_js" ||
    toolName === "sandbox_run_local_command" ||
    (toolName === "run_workspace_python" &&
      Boolean(
        output &&
          typeof output === "object" &&
          (output as Record<string, unknown>).__pwSandboxLiveHandled
      ));
  return isCodeTool;
}

function executionLanguage(
  toolName: string, inObj: Record<string, unknown>, outObj: Record<string, unknown>
) {
  return typeof inObj.language === "string" && inObj.language
    ? inObj.language.toLowerCase()
    : typeof outObj.language === "string" && outObj.language
      ? outObj.language.toLowerCase()
      : toolName === "run_workspace_js"
        ? "javascript"
        : toolName === "sandbox_run_local_command"
          ? "bash"
          : "python";
}
