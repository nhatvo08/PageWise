import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import { BUILTIN_SKILL_PRESETS } from "../skills-presets";
import { pluginCommands } from "./commands";
import {
  chatPluginManifest,
  type ChatPluginManifest,
  type InstalledChatPlugin,
  type PluginSurface,
} from "./manifest";

const table = schema.chatPlugins;

export function listChatPlugins(surface?: PluginSurface): InstalledChatPlugin[] {
  const rows = getDb().select().from(table)
    .where(surface ? eq(table.enabled, 1) : undefined)
    .orderBy(asc(table.id)).all();
  return rows.flatMap((row) => {
    // Isolate corrupt or unsupported manifests so they cannot break chat.
    const parsed = chatPluginManifest.safeParse(safeJsonParse<unknown>(row.manifestJson, null));
    if (!parsed.success || parsed.data.id !== row.id) return [];
    if (surface && !parsed.data.surfaces.includes(surface)) return [];
    return [{ manifest: parsed.data, enabled: row.enabled === 1, updatedAt: row.updatedAt }];
  });
}

export function listPluginCommands(surface: PluginSurface) {
  return listChatPlugins(surface).flatMap(({ manifest }) => pluginCommands(manifest));
}

export function installChatPlugin(input: ChatPluginManifest) {
  const manifest = chatPluginManifest.parse(input);
  const inserted = getDb().insert(table).values({
    id: manifest.id, manifestJson: JSON.stringify(manifest), updatedAt: Date.now(),
  }).onConflictDoNothing().run();
  if (!inserted.changes) throw new ApiError(409, "Plugin ID already installed", "duplicate_plugin");
}

export function updateChatPlugin(id: string, change: { enabled: boolean } | { manifest: ChatPluginManifest }) {
  const db = getDb();
  db.transaction((tx) => {
    const current = tx.select().from(table).where(eq(table.id, id)).get();
    if (!current) throw new ApiError(404, "Plugin not found");
    const manifest = chatPluginManifest.parse(
      "manifest" in change ? change.manifest : JSON.parse(current.manifestJson)
    );
    if (manifest.id !== id) throw new ApiError(400, "Plugin ID cannot change");
    // Editing changes what the user has reviewed. Require explicit activation again.
    const enabled = "enabled" in change && change.enabled;
    if (enabled) {
      const slugs = new Set(pluginCommands(manifest).map((c) => c.slug));
      const skills = tx.select({ slug: schema.chatSkills.slug }).from(schema.chatSkills).all();
      if ([...BUILTIN_SKILL_PRESETS, ...skills].some(({ slug }) => slugs.has(slug))) {
        throw new ApiError(409, "A skill already uses this command", "skill_conflict");
      }
      const mcpNames = new Set(manifest.tools.filter((t) => t.kind === "mcp").map((t) => t.name));
      if (mcpNames.size && manifest.surfaces.some((surface) =>
        listChatPlugins(surface).some(({ manifest: other }) =>
          other.id !== id && other.tools.some((t) => t.kind === "mcp" && mcpNames.has(t.name))
        )
      )) throw new ApiError(409, "MCP tool already linked", "mcp_conflict");
    }
    tx.update(table).set({
      enabled: enabled ? 1 : 0,
      manifestJson: JSON.stringify(manifest),
      updatedAt: Date.now(),
    }).where(eq(table.id, id)).run();
  });
}

export function removeChatPlugin(id: string) {
  const result = getDb().delete(table).where(eq(table.id, id)).run();
  if (!result.changes) throw new ApiError(404, "Plugin not found");
}
