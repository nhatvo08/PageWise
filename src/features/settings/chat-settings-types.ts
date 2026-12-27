export {
  type ChatMessageStyle, type ChatAccentPreset, type ChatFontFamily, type ChatContentWidth,
  type ChatAppearanceSettings, DEFAULT_CHAT_APPEARANCE, type ChatAccentPaletteItem,
  CHAT_ACCENT_PRESETS, getChatAccentCssVars, getChatFontCssFamily, getChatWidthClass,
  parseChatAppearance,
} from "./chat-appearance";
export {
  type StarterRuleTemplate, type BuiltInSlashCommandMeta, BUILTIN_SLASH_COMMAND_META,
  STARTER_CHAT_RULES,
} from "./chat-command-presets";

export type ChatSendKeyMode = "enter" | "ctrl_enter";
export type ChatMessageDensity = "comfortable" | "compact";
export type ChatReasoningDefault =
  | "auto"
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high";

export interface WorkspaceToolPermissions {
  library: boolean;
  notes: boolean;
  courses: boolean;
  proposeWrites: boolean;
}

export const DEFAULT_WORKSPACE_TOOL_PERMISSIONS: WorkspaceToolPermissions = {
  library: true,
  notes: true,
  courses: true,
  proposeWrites: true,
};

export interface ChatCustomRule {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
  updatedAt: number;
}

export interface ChatMemoryItem {
  id: string;
  content: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ChatCustomSlashCommand {
  id: string;
  command: string; // e.g. "/review"
  label: string;
  description: string;
  promptTemplate: string; // supports {{input}}, {{selection}}, {{files}}, {{unit}}
  overridesBuiltInId?: string;
  skillSlug?: string;
  category?: "workflow" | "file" | "content" | "system" | "custom";
  surfaces?: "both" | "standalone" | "reader";
  runtimePatch?: {
    webSearch?: boolean;
    urlContext?: boolean;
    codeExecution?: boolean;
    workspaceTools?: boolean;
  };
}

export function clampTtsRate(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 1.0;
  return Math.min(2.0, Math.max(0.75, Math.round(num * 20) / 20));
}

export function parseSendKeyMode(raw: unknown): ChatSendKeyMode {
  return raw === "ctrl_enter" ? "ctrl_enter" : "enter";
}

export function parseMessageDensity(raw: unknown): ChatMessageDensity {
  return raw === "compact" ? "compact" : "comfortable";
}

export function parseReasoningDefault(raw: unknown): ChatReasoningDefault {
  if (
    raw === "none" ||
    raw === "minimal" ||
    raw === "low" ||
    raw === "medium" ||
    raw === "high" ||
    raw === "auto"
  ) {
    return raw;
  }
  return "auto";
}

export function parseWorkspaceToolPermissions(
  raw: string | undefined
): WorkspaceToolPermissions {
  if (!raw) return { ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS };
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceToolPermissions>;
    return {
      library: parsed.library !== false,
      notes: parsed.notes !== false,
      courses: parsed.courses !== false,
      proposeWrites: parsed.proposeWrites !== false,
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS };
  }
}

export function parseChatCustomRules(raw: string | undefined): ChatCustomRule[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: ChatCustomRule[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : "";
      const title =
        typeof rec.title === "string" ? rec.title.trim().slice(0, 120) : "";
      const content =
        typeof rec.content === "string" ? rec.content.trim().slice(0, 2000) : "";
      if (!id || (!title && !content)) continue;
      out.push({
        id,
        title: title || content.slice(0, 48),
        content,
        enabled: rec.enabled !== false,
        updatedAt:
          typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
            ? rec.updatedAt
            : 0,
      });
      if (out.length >= 30) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function parseChatMemoryItems(raw: unknown): ChatMemoryItem[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out: ChatMemoryItem[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const content =
      typeof rec.content === "string" ? rec.content.trim().slice(0, 1200) : "";
    if (!content) continue;
    const createdAt =
      typeof rec.createdAt === "number" && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : 0;
    const updatedAt =
      typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : createdAt;
    out.push({
      id:
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim()
          : `mem-${createdAt || out.length}`,
      content,
      enabled: rec.enabled !== false,
      createdAt,
      updatedAt,
    });
    if (out.length >= 60) break;
  }
  return out;
}

export function normalizeSlashCommandTrigger(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+/, "")
    .replace(/[^a-z0-9_-]/g, "");
  return cleaned ? `/${cleaned.slice(0, 24)}` : "";
}

const VALID_SLASH_CATEGORIES = new Set<
  NonNullable<ChatCustomSlashCommand["category"]>
>(["workflow", "file", "content", "system", "custom"]);

const VALID_SLASH_SURFACES = new Set<
  NonNullable<ChatCustomSlashCommand["surfaces"]>
>(["both", "standalone", "reader"]);

function readTrimmedField(raw: unknown, maxLen: number): string {
  return typeof raw === "string" ? raw.trim().slice(0, maxLen) : "";
}

function parseSlashRuntimePatch(
  raw: unknown
): ChatCustomSlashCommand["runtimePatch"] {
  if (!raw || typeof raw !== "object") return undefined;
  const rp = raw as Record<string, unknown>;
  const patch: NonNullable<ChatCustomSlashCommand["runtimePatch"]> = {};
  if (rp.webSearch) patch.webSearch = true;
  if (rp.urlContext) patch.urlContext = true;
  if (rp.codeExecution) patch.codeExecution = true;
  if (rp.workspaceTools) patch.workspaceTools = true;
  return patch;
}

function parseSlashCommandItem(item: unknown): ChatCustomSlashCommand | null {
  if (!item || typeof item !== "object") return null;
  const rec = item as Record<string, unknown>;
  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  const command =
    typeof rec.command === "string"
      ? normalizeSlashCommandTrigger(rec.command)
      : "";
  const promptTemplate = readTrimmedField(rec.promptTemplate, 3000);
  if (!id || !command || !promptTemplate) return null;

  const label = readTrimmedField(rec.label, 80);
  const description = readTrimmedField(rec.description, 200);
  const overridesBuiltInId = readTrimmedField(rec.overridesBuiltInId, 60);
  const skillSlug = readTrimmedField(rec.skillSlug, 60);
  const category =
    typeof rec.category === "string" &&
    VALID_SLASH_CATEGORIES.has(
      rec.category as NonNullable<ChatCustomSlashCommand["category"]>
    )
      ? (rec.category as NonNullable<ChatCustomSlashCommand["category"]>)
      : undefined;
  const surfaces =
    typeof rec.surfaces === "string" &&
    VALID_SLASH_SURFACES.has(
      rec.surfaces as NonNullable<ChatCustomSlashCommand["surfaces"]>
    )
      ? (rec.surfaces as NonNullable<ChatCustomSlashCommand["surfaces"]>)
      : undefined;

  return {
    id,
    command,
    label: label || command,
    description,
    promptTemplate,
    ...(overridesBuiltInId ? { overridesBuiltInId } : {}),
    ...(skillSlug ? { skillSlug } : {}),
    ...(category ? { category } : {}),
    ...(surfaces ? { surfaces } : {}),
    runtimePatch: parseSlashRuntimePatch(rec.runtimePatch),
  };
}

export function parseChatCustomSlashCommands(
  raw: string | undefined
): ChatCustomSlashCommand[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: ChatCustomSlashCommand[] = [];
    for (const item of parsed) {
      const cmd = parseSlashCommandItem(item);
      if (!cmd) continue;
      out.push(cmd);
      if (out.length >= 60) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function parseDisabledSlashCommands(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .slice(0, 30);
  } catch {
    return [];
  }
}
