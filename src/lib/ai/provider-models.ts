import { z } from "zod";

export const PROVIDER_MODEL_ROLES = [
  "chat",
  "fast",
  "vision",
  "embedding",
] as const;

export type ProviderModelRole = (typeof PROVIDER_MODEL_ROLES)[number];
export type ProviderModelKind = "chat" | "embedding";

export interface ProviderModelEntry {
  id: string;
  kind: ProviderModelKind;
  roles: ProviderModelRole[];
}

export const providerModelRoleSchema = z.enum([
  "chat",
  "fast",
  "vision",
  "embedding",
]);

export const providerModelEntrySchema = z.object({
  id: z.string().trim().min(1).max(200),
  kind: z.enum(["chat", "embedding"]),
  roles: z.array(providerModelRoleSchema).max(4).optional().default([]),
});

export const providerModelsSchema = z
  .array(providerModelEntrySchema)
  .max(50);

const CHAT_ROLES = new Set<ProviderModelRole>(["chat", "fast", "vision"]);
const EMBEDDING_ROLES = new Set<ProviderModelRole>(["embedding"]);

function allowedRolesFor(kind: ProviderModelKind): Set<ProviderModelRole> {
  return kind === "chat" ? CHAT_ROLES : EMBEDDING_ROLES;
}

function cleanRoles(
  kind: ProviderModelKind,
  roles: unknown
): ProviderModelRole[] {
  if (!Array.isArray(roles)) return [];
  const allowed = allowedRolesFor(kind);
  const out: ProviderModelRole[] = [];
  for (const rawRole of roles) {
    if (
      typeof rawRole === "string" &&
      allowed.has(rawRole as ProviderModelRole) &&
      !out.includes(rawRole as ProviderModelRole)
    ) {
      out.push(rawRole as ProviderModelRole);
    }
  }
  return out;
}

export function isChatProviderModel(model: ProviderModelEntry): boolean {
  return model.kind === "chat";
}

export function isEmbeddingProviderModel(model: ProviderModelEntry): boolean {
  return model.kind === "embedding";
}

export function getModelWithRole(
  models: ProviderModelEntry[],
  role: ProviderModelRole
): ProviderModelEntry | undefined {
  const candidates = models.filter((model) =>
    role === "embedding" ? model.kind === "embedding" : model.kind === "chat"
  );
  return candidates.find((model) => model.roles.includes(role));
}

export function getPrimaryChatModel(
  models: ProviderModelEntry[],
  fallbackModel = ""
): string {
  const withRole = getModelWithRole(models, "chat");
  if (withRole) return withRole.id;
  const firstChat = models.find((model) => model.kind === "chat");
  return firstChat?.id || fallbackModel.trim();
}

export function getPrimaryEmbeddingModel(
  models: ProviderModelEntry[],
  fallbackModel = ""
): string {
  const withRole = getModelWithRole(models, "embedding");
  if (withRole) return withRole.id;
  const firstEmbedding = models.find((model) => model.kind === "embedding");
  return firstEmbedding?.id || fallbackModel.trim();
}

export function getProviderModelForRole(
  models: ProviderModelEntry[],
  role: ProviderModelRole,
  fallbackModel = ""
): string {
  if (role === "embedding") {
    return getPrimaryEmbeddingModel(models, fallbackModel);
  }
  if (role === "chat") {
    return getPrimaryChatModel(models, fallbackModel);
  }
  const selected = getModelWithRole(models, role);
  if (selected) return selected.id;
  return getPrimaryChatModel(models, fallbackModel);
}

export interface NormalizeProviderModelsOptions {
  /** Keep blank rows so an editor can add a row before its model ID is typed. */
  preserveEmpty?: boolean;
  fallbackChatModel?: string;
  fallbackEmbeddingModel?: string;
}

/**
 * Normalizes a model library into a deterministic shape:
 * - model IDs are unique and trimmed;
 * - each role is assigned to at most one model;
 * - chat/embedding always have a primary model when a compatible model exists;
 * - fast/vision are optional and fall back to the primary chat model at runtime.
 */
export function normalizeProviderModels(
  input: unknown,
  options: NormalizeProviderModelsOptions = {}
): ProviderModelEntry[] {
  const preserveEmpty = options.preserveEmpty === true;
  const source = Array.isArray(input) ? input.slice(0, 50) : [];
  const models: ProviderModelEntry[] = [];
  const indexById = new Map<string, number>();
  let blankCount = 0;

  for (const raw of source) {
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";
    if (!id) {
      if (!preserveEmpty) continue;
      // Keep only a small number of blank rows in an editor.
      if (blankCount >= 20) continue;
      blankCount++;
      models.push({
        id: "",
        kind: record.kind === "embedding" ? "embedding" : "chat",
        roles: [],
      });
      continue;
    }

    const kind: ProviderModelKind =
      record.kind === "embedding" ? "embedding" : "chat";
    const roles = cleanRoles(kind, record.roles);
    const existingIndex = indexById.get(id);
    if (existingIndex !== undefined) {
      const existing = models[existingIndex];
      if (existing.kind === kind) {
        existing.roles = Array.from(new Set([...existing.roles, ...roles]));
      }
      continue;
    }
    indexById.set(id, models.length);
    models.push({ id, kind, roles });
  }

  const fallbackChat = (options.fallbackChatModel || "").trim();
  const fallbackEmbedding = (options.fallbackEmbeddingModel || "").trim();

  if (fallbackChat && !models.some((model) => model.kind === "chat")) {
    models.push({ id: fallbackChat, kind: "chat", roles: [] });
  }
  if (
    fallbackEmbedding &&
    !models.some((model) => model.kind === "embedding")
  ) {
    models.push({ id: fallbackEmbedding, kind: "embedding", roles: [] });
  }

  ensureSingleRole(models, "chat", fallbackChat);
  ensureSingleRole(models, "embedding", fallbackEmbedding);
  ensureSingleRole(models, "fast");
  ensureSingleRole(models, "vision");

  return models;
}

function ensureSingleRole(
  models: ProviderModelEntry[],
  role: ProviderModelRole,
  preferredModelId = ""
): void {
  const candidates = models.filter((model) => {
    if (model.kind === "embedding") return role === "embedding";
    return role !== "embedding";
  });
  if (candidates.length === 0) return;

  let target = candidates.find((model) => model.roles.includes(role));
  if (!target && preferredModelId) {
    target = candidates.find((model) => model.id === preferredModelId);
  }
  if (!target && (role === "chat" || role === "embedding")) {
    target = candidates[0];
  }

  for (const model of candidates) {
    model.roles = model.roles.filter((item) => item !== role);
  }
  if (target) target.roles.push(role);
}

export function parseProviderModelsJson(
  rawJson: string | null | undefined,
  options: NormalizeProviderModelsOptions = {}
): ProviderModelEntry[] {
  if (!rawJson || !rawJson.trim()) {
    return normalizeProviderModels([], options);
  }
  try {
    return normalizeProviderModels(JSON.parse(rawJson), options);
  } catch {
    return normalizeProviderModels([], options);
  }
}

export function serializeProviderModels(models: unknown): string {
  return JSON.stringify(normalizeProviderModels(models));
}

export function setProviderModelRole(
  models: ProviderModelEntry[],
  role: ProviderModelRole,
  modelId: string | null
): ProviderModelEntry[] {
  const targetId = (modelId || "").trim();
  return models.map((model) => {
    const roles = model.roles.filter((item) => item !== role);
    if (targetId && model.id === targetId) {
      const canHoldRole =
        role === "embedding"
          ? model.kind === "embedding"
          : model.kind === "chat";
      if (canHoldRole) roles.push(role);
    }
    return { ...model, roles };
  });
}

export function providerModelsToRoleFlags(
  models: ProviderModelEntry[]
): Record<ProviderModelRole, string> {
  return {
    chat: getPrimaryChatModel(models),
    fast: getModelWithRole(models, "fast")?.id || "",
    vision: getModelWithRole(models, "vision")?.id || "",
    embedding: getPrimaryEmbeddingModel(models),
  };
}
