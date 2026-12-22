import JSZip from "jszip";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { assertSafeZipArchive } from "@/lib/adapters/zip-safety";
import {
  BUILTIN_SKILL_PRESETS,
  type ChatSkillItem,
  type ChatSkillReference,
  type ChatSkillToolPresets,
} from "./skills-presets";

export function normalizeSkillSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+/, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || `skill-${Date.now().toString(36)}`;
}

function rowToSkillItem(
  row: typeof schema.chatSkills.$inferSelect
): ChatSkillItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    icon: row.icon,
    category: row.category,
    instructionsMarkdown: row.instructionsMarkdown,
    references: safeJsonParse<ChatSkillReference[]>(row.referencesJson, []),
    toolPresets: safeJsonParse<ChatSkillToolPresets>(row.toolPresetsJson, {}),
    isBuiltIn: row.isBuiltIn === 1,
    isCustomized: row.isCustomized === 1,
    enabled: row.enabled === 1,
    scope: row.scope === "project" ? "project" : "global",
    projectId: row.projectId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function ensureBuiltInSkillsSeeded(): void {
  const db = getDb();
  const existingIds = new Set(
    db
      .select({ id: schema.chatSkills.id })
      .from(schema.chatSkills)
      .where(eq(schema.chatSkills.isBuiltIn, 1))
      .all()
      .map((r) => r.id)
  );
  const now = Date.now();
  for (const preset of BUILTIN_SKILL_PRESETS) {
    if (existingIds.has(preset.id)) continue;
    db.insert(schema.chatSkills)
      .values({
        id: preset.id,
        slug: preset.slug,
        name: preset.name,
        description: preset.description,
        icon: preset.icon,
        category: preset.category,
        instructionsMarkdown: preset.instructionsMarkdown,
        referencesJson: JSON.stringify(preset.references),
        toolPresetsJson: JSON.stringify(preset.toolPresets),
        isBuiltIn: 1,
        isCustomized: 0,
        enabled: 1,
        scope: "global",
        projectId: null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .run();
  }
}

export function listChatSkills(opts?: {
  projectId?: string | null;
  includeDisabled?: boolean;
}): ChatSkillItem[] {
  ensureBuiltInSkillsSeeded();
  const db = getDb();
  const projectId = opts?.projectId?.trim() || null;

  const whereScope = projectId
    ? or(
        and(eq(schema.chatSkills.scope, "global"), isNull(schema.chatSkills.projectId)),
        eq(schema.chatSkills.projectId, projectId)
      )
    : eq(schema.chatSkills.scope, "global");

  const rows = db
    .select()
    .from(schema.chatSkills)
    .where(whereScope)
    .orderBy(asc(schema.chatSkills.isBuiltIn), asc(schema.chatSkills.name))
    .all();

  const items = rows.map(rowToSkillItem);
  return opts?.includeDisabled ? items : items.filter((s) => s.enabled);
}

export function getChatSkillById(id: string): ChatSkillItem | null {
  ensureBuiltInSkillsSeeded();
  const row = getDb()
    .select()
    .from(schema.chatSkills)
    .where(eq(schema.chatSkills.id, id))
    .get();
  return row ? rowToSkillItem(row) : null;
}

export function getChatSkillBySlug(
  slug: string,
  projectId?: string | null
): ChatSkillItem | null {
  const norm = normalizeSkillSlug(slug);
  const list = listChatSkills({ projectId, includeDisabled: true });
  return (
    list.find((s) => s.slug === norm && s.scope === "project") ??
    list.find((s) => s.slug === norm) ??
    null
  );
}

export interface CreateChatSkillInput {
  slug?: string;
  name: string;
  description?: string;
  icon?: string;
  category?: string;
  instructionsMarkdown: string;
  references?: ChatSkillReference[];
  toolPresets?: ChatSkillToolPresets;
  enabled?: boolean;
  scope?: "global" | "project";
  projectId?: string | null;
}

export function createChatSkill(input: CreateChatSkillInput): ChatSkillItem {
  ensureBuiltInSkillsSeeded();
  const db = getDb();
  const now = Date.now();
  const baseSlug = normalizeSkillSlug(input.slug || input.name);
  let slug = baseSlug;
  let suffix = 2;
  while (
    db
      .select({ id: schema.chatSkills.id })
      .from(schema.chatSkills)
      .where(eq(schema.chatSkills.slug, slug))
      .get()
  ) {
    slug = `${baseSlug.slice(0, 42)}-${suffix}`;
    suffix += 1;
  }

  const scope = input.scope === "project" && input.projectId ? "project" : "global";
  const row = {
    id: createId("skill"),
    assistantId: null, triggersJson: "{}", boundToolIdsJson: "[]",
    slug,
    name: input.name.trim().slice(0, 120) || slug,
    description: (input.description ?? "").trim().slice(0, 500),
    icon: (input.icon ?? "sparkles").trim().slice(0, 40) || "sparkles",
    category: (input.category ?? "custom").trim().slice(0, 40) || "custom",
    instructionsMarkdown: input.instructionsMarkdown.slice(0, 60_000),
    referencesJson: JSON.stringify((input.references ?? []).slice(0, 20)),
    toolPresetsJson: JSON.stringify(input.toolPresets ?? {}),
    isBuiltIn: 0,
    isCustomized: 0,
    enabled: input.enabled === false ? 0 : 1,
    scope,
    projectId: scope === "project" ? input.projectId ?? null : null,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.chatSkills).values(row).run();
  return rowToSkillItem(row);
}

export interface UpdateChatSkillInput {
  slug?: string;
  name?: string;
  description?: string;
  icon?: string;
  category?: string;
  instructionsMarkdown?: string;
  references?: ChatSkillReference[];
  toolPresets?: ChatSkillToolPresets;
  enabled?: boolean;
  scope?: "global" | "project";
  projectId?: string | null;
}

export function updateChatSkill(
  id: string,
  patch: UpdateChatSkillInput
): ChatSkillItem | null {
  ensureBuiltInSkillsSeeded();
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatSkills)
    .where(eq(schema.chatSkills.id, id))
    .get();
  if (!existing) return null;

  const contentModified =
    patch.slug !== undefined ||
    patch.name !== undefined ||
    patch.description !== undefined ||
    patch.icon !== undefined ||
    patch.category !== undefined ||
    patch.instructionsMarkdown !== undefined ||
    patch.references !== undefined ||
    patch.toolPresets !== undefined;

  const nextScope =
    patch.scope !== undefined
      ? patch.scope === "project" && (patch.projectId ?? existing.projectId)
        ? "project"
        : "global"
      : existing.scope;

  const nextProjectId =
    nextScope === "project"
      ? (patch.projectId !== undefined ? patch.projectId : existing.projectId)
      : null;

  const updates: Partial<typeof schema.chatSkills.$inferInsert> = {
    updatedAt: Date.now(),
    ...(patch.slug !== undefined ? { slug: normalizeSkillSlug(patch.slug) } : {}),
    ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 120) || existing.name } : {}),
    ...(patch.description !== undefined ? { description: patch.description.trim().slice(0, 500) } : {}),
    ...(patch.icon !== undefined ? { icon: patch.icon.trim().slice(0, 40) || "sparkles" } : {}),
    ...(patch.category !== undefined ? { category: patch.category.trim().slice(0, 40) || "general" } : {}),
    ...(patch.instructionsMarkdown !== undefined
      ? { instructionsMarkdown: patch.instructionsMarkdown.slice(0, 60_000) }
      : {}),
    ...(patch.references !== undefined
      ? { referencesJson: JSON.stringify(patch.references.slice(0, 20)) }
      : {}),
    ...(patch.toolPresets !== undefined
      ? { toolPresetsJson: JSON.stringify(patch.toolPresets) }
      : {}),
    ...(patch.enabled !== undefined ? { enabled: patch.enabled ? 1 : 0 } : {}),
    scope: nextScope,
    projectId: nextProjectId,
    ...(existing.isBuiltIn === 1 && contentModified ? { isCustomized: 1 } : {}),
  };

  db.update(schema.chatSkills).set(updates).where(eq(schema.chatSkills.id, id)).run();
  return getChatSkillById(id);
}

export function resetBuiltInSkill(id: string): ChatSkillItem | null {
  const preset = BUILTIN_SKILL_PRESETS.find((p) => p.id === id);
  if (!preset) return null;
  const db = getDb();
  db.update(schema.chatSkills)
    .set({
      slug: preset.slug,
      name: preset.name,
      description: preset.description,
      icon: preset.icon,
      category: preset.category,
      instructionsMarkdown: preset.instructionsMarkdown,
      referencesJson: JSON.stringify(preset.references),
      toolPresetsJson: JSON.stringify(preset.toolPresets),
      isCustomized: 0,
      enabled: 1,
      scope: "global",
      projectId: null,
      updatedAt: Date.now(),
    })
    .where(eq(schema.chatSkills.id, id))
    .run();
  return getChatSkillById(id);
}

export function duplicateChatSkill(id: string): ChatSkillItem | null {
  const source = getChatSkillById(id);
  if (!source) return null;
  return createChatSkill({
    slug: `${source.slug}-copy`,
    name: `${source.name} (Copy)`,
    description: source.description,
    icon: source.icon,
    category: source.category,
    instructionsMarkdown: source.instructionsMarkdown,
    references: source.references,
    toolPresets: source.toolPresets,
    enabled: true,
    scope: source.scope,
    projectId: source.projectId,
  });
}

export function deleteChatSkill(id: string): boolean {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatSkills)
    .where(eq(schema.chatSkills.id, id))
    .get();
  if (!existing) return false;
  if (existing.isBuiltIn === 1) {
    // Built-in skills are disabled rather than permanently deleted so users can re-enable/reset
    db.update(schema.chatSkills)
      .set({ enabled: 0, updatedAt: Date.now() })
      .where(eq(schema.chatSkills.id, id))
      .run();
    return true;
  }
  db.delete(schema.chatSkills).where(eq(schema.chatSkills.id, id)).run();
  return true;
}

/**
 * Parses a SKILL.md file with optional YAML frontmatter (`--- ... ---`).
 */
export function parseSkillMarkdown(
  rawMarkdown: string,
  fallbackName = "Imported Skill"
): CreateChatSkillInput {
  const trimmed = rawMarkdown.replace(/\r\n/g, "\n").trim();
  const fmMatch = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(trimmed);
  const meta: Record<string, string> = {};
  let body = trimmed;

  if (fmMatch) {
    body = fmMatch[2].trim();
    for (const line of fmMatch[1].split("\n")) {
      const m = /^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/.exec(line.trim());
      if (m) {
        meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, "");
      }
    }
  }

  const name = meta.name || fallbackName;
  return {
    slug: meta.slug || normalizeSkillSlug(name),
    name,
    description: meta.description || "",
    icon: meta.icon || "sparkles",
    category: meta.category || "custom",
    instructionsMarkdown: body,
  };
}

export function serializeSkillMarkdown(skill: ChatSkillItem): string {
  const esc = (v: string) => v.replace(/\n/g, " ").replace(/"/g, '\\"');
  return [
    "---",
    `name: "${esc(skill.name)}"`,
    `slug: "${esc(skill.slug)}"`,
    `description: "${esc(skill.description)}"`,
    `category: "${esc(skill.category)}"`,
    `icon: "${esc(skill.icon)}"`,
    "---",
    "",
    skill.instructionsMarkdown.trim(),
    "",
  ].join("\n");
}

export async function importSkillFromZip(
  buffer: Buffer,
  fallbackName = "Imported Skill"
): Promise<ChatSkillItem> {
  await assertSafeZipArchive(buffer, {
    maxEntries: 100,
    maxTotalBytes: 10 * 1024 * 1024,
    maxEntryBytes: 2 * 1024 * 1024,
  });
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter((e) => !e.dir);

  const skillEntry =
    entries.find((e) => /(^|\/)skill\.md$/i.test(e.name)) ??
    entries.find((e) => e.name.toLowerCase().endsWith(".md"));
  if (!skillEntry) {
    throw new Error("ZIP archive must contain a SKILL.md file");
  }

  const skillMd = await skillEntry.async("string");
  const parsed = parseSkillMarkdown(skillMd, fallbackName);
  const references: ChatSkillReference[] = [];

  for (const entry of entries) {
    if (entry.name === skillEntry.name) continue;
    if (entry.name.includes("__MACOSX") || entry.name.endsWith(".DS_Store")) continue;
    const rel = entry.name
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .split("/")
      .filter((s) => s && s !== "." && s !== "..")
      .join("/");
    if (!rel) continue;
    const content = (await entry.async("string")).slice(0, 30_000);
    references.push({ path: rel, content });
    if (references.length >= 20) break;
  }

  return createChatSkill({ ...parsed, references });
}

export async function exportSkillToZip(skill: ChatSkillItem): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("SKILL.md", serializeSkillMarkdown(skill));
  for (const ref of skill.references) {
    const clean = ref.path
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .split("/")
      .filter((s) => s && s !== "." && s !== "..")
      .join("/");
    if (clean && clean.toLowerCase() !== "skill.md") {
      zip.file(clean, ref.content);
    }
  }
  return zip.generateAsync({ type: "nodebuffer" });
}
