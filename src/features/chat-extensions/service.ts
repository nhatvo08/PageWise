import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import { buildInputSchema } from "./engines/schema-builder";
import { resolveScoped, scopeOf } from "./scope";
import {
  preferences, specs, type Collection, type CustomToolSpec, type Spec,
  type Scope, type Tier, type Step,
} from "./schemas";
import type { PluginSurface as Surface } from "./legacy";

const tables = { tools: schema.chatCustomTools, commands: schema.chatCustomCommands,
  hooks: schema.chatHooks, skills: schema.chatSkills, plugins: schema.chatPlugins };
const prefix = "chat.extensions.";
const preferenceKeys = Object.keys(preferences.shape);
export function getPreferences() {
  const rows = getDb().select().from(schema.appSettings)
    .where(inArray(schema.appSettings.key, preferenceKeys.map(k => prefix + k))).all();
  const settings = Object.fromEntries(rows.map(row => {
    const key = row.key.slice(prefix.length);
    return [key, key === "folder" ? row.value : safeJsonParse(row.value, undefined)];
  }));
  const parsed = preferences.safeParse(settings);
  return parsed.success ? parsed.data : preferences.parse({});
}
export function savePreferences(raw: unknown) {
  const parsed = preferences.parse(raw);
  getDb().transaction(tx => {
    for (const [name,value] of Object.entries(parsed)) {
      const set = { value: typeof value === "string" ? value : JSON.stringify(value), updatedAt: Date.now() };
      tx.insert(schema.appSettings).values({ key: prefix + name, ...set })
        .onConflictDoUpdate({ target: schema.appSettings.key, set }).run();
    }
  });
  return parsed;
}

export function stepsTier(steps: Step[], tools: CustomToolSpec[], path: string[] = []): Tier {
  let tier: Tier = "safe";
  for (const step of steps) {
    if (step.kind === "sub_prompt") tier = "network";
    if (step.kind !== "tool_call") continue;
    const tool = tools.find(t => t.slug === step.tool);
    if (!tool || path.includes(step.tool) || path.length >= 6) return "local_shell";
    const next = securityTier(tool, tools, [...path, step.tool]);
    if (next === "local_shell") return next;
    if (next === "network") tier = next;
  }
  return tier;
}
export function securityTier(spec: Spec, tools: CustomToolSpec[] = [], path: string[] = []): Tier {
  if ("tools" in spec) {
    const tiers = [...spec.tools, ...spec.commands].map(t => securityTier(t, spec.tools));
    return tiers.includes("local_shell") ? "local_shell" : tiers.includes("network") ? "network" : "safe";
  }
  if ("mode" in spec) return stepsTier(spec.steps, tools, path);
  if (!("kind" in spec)) return "safe";
  if (spec.kind === "cli") return "local_shell";
  if (spec.kind === "http" || spec.kind === "mcp") return "network";
  return spec.kind === "workflow" ? stepsTier(spec.config.steps, tools, path) : "safe";
}

export function listItems<K extends Collection>(key: K) {
  const rows = getDb().select().from(tables[key]).all();
  return rows.flatMap(row => {
    if ("schemaVersion" in row && row.schemaVersion !== 2) return [];
    const raw = "manifestJson" in row ? safeJsonParse(String(row.manifestJson), null) :
      Object.fromEntries(Object.entries(row).map(([k,v]) =>
        k.endsWith("Json") ? [k.slice(0,-4), safeJsonParse(String(v), null)] :
        [k, k === "confirmOnExecute" ? !!v : v]));
    const parsed = specs[key].safeParse(raw);
    if (!parsed.success) return [];
    return [{ id: row.id, enabled: !!row.enabled, updatedAt: row.updatedAt,
      builtIn: "isBuiltIn" in row && !!row.isBuiltIn,
      source: "source" in row ? String(row.source) : "db",
      sourcePath: "sourcePath" in row ? row.sourcePath as string | null : null,
      spec: parsed.data as (typeof specs)[K]["_output"] }];
  });
}

export function identity(spec: Spec) {
  return JSON.stringify([scopeOf(spec), "slug" in spec ? spec.slug : spec.id]);
}
export function saveItem(key: Collection, raw: unknown, enabled: boolean, id?: string, sourcePath?: string) {
  const spec = specs[key].parse(raw);
  const db = getDb();
  const all = listItems(key);
  const existing = all.find(r => r.id === id);
  if (id && !existing) throw new ApiError(404, "Unknown extension");
  if (existing?.builtIn) throw new ApiError(403, "Manage built-ins in Skills");
  if (all.some(r => r.id !== id && identity(spec) === identity(r.spec))) throw new ApiError(409, "Duplicate extension");
  const now = Date.now();
  const data = { ...scopeOf(spec), enabled: Number(enabled), updatedAt: now };
  const uid = id ?? crypto.randomUUID();
  const common = { id: uid, createdAt: now, ...data, name: spec.name, description: spec.description };
  const json = JSON.stringify;
  if ("schemaVersion" in spec) {
    if (id && id !== spec.id) throw new ApiError(409, "Plugin ID cannot change");
    if (!id && db.select().from(schema.chatPlugins).where(eq(schema.chatPlugins.id, spec.id)).get())
      throw new ApiError(409, "Duplicate plugin ID");
    for (const tool of spec.tools) buildInputSchema(tool.inputSchema);
    for (const cmd of spec.commands) buildInputSchema(cmd.argsSchema);
    const set = { ...data, schemaVersion: 2, manifestJson: json(spec),
      source: sourcePath ? "local_fs" : existing?.source ?? "db", sourcePath: sourcePath ?? existing?.sourcePath };
    db.insert(schema.chatPlugins).values({ id: spec.id, ...set })
      .onConflictDoUpdate({ target: schema.chatPlugins.id, set }).run();
    return { id: spec.id };
  }
  const base = { ...common, slug: spec.slug };
  if ("kind" in spec) {
    buildInputSchema(spec.inputSchema);
    const set = { ...base, kind: spec.kind, inputSchemaJson: json(spec.inputSchema), configJson: json(spec.config),
      securityTier: securityTier(spec, listItems("tools").map(r => r.spec)), confirmOnExecute: Number(spec.confirmOnExecute) };
    db.insert(tables.tools).values(set).onConflictDoUpdate({ target: tables.tools.id, set: { ...set, createdAt: undefined } }).run();
  } else if ("mode" in spec) {
    buildInputSchema(spec.argsSchema);
    const set = { ...base, mode: spec.mode, promptTemplate: spec.promptTemplate, skillSlug: spec.skillSlug ?? null,
      argsSchemaJson: json(spec.argsSchema), stepsJson: json(spec.steps),
      runtimeOverridesJson: json(spec.runtimeOverrides), surfacesJson: json(spec.surfaces) };
    db.insert(tables.commands).values(set).onConflictDoUpdate({ target: tables.commands.id, set: { ...set, createdAt: undefined } }).run();
  } else if ("event" in spec) {
    const set = { ...base, event: spec.event, actionKind: spec.actionKind, priority: spec.priority,
      matcherJson: json(spec.matcher), configJson: json(spec.config) };
    db.insert(tables.hooks).values(set).onConflictDoUpdate({ target: tables.hooks.id, set: { ...set, createdAt: undefined } }).run();
  } else {
    const set = { ...base, instructionsMarkdown: spec.instructionsMarkdown, referencesJson: json(spec.references),
      triggersJson: json(spec.triggers), boundToolIdsJson: json(spec.boundToolIds) };
    db.insert(tables.skills).values(set).onConflictDoUpdate({ target: tables.skills.id, set: { ...set, createdAt: undefined } }).run();
  }
  return { id: uid };
}
export function deleteItem(key: Collection, id: string) {
  const table = tables[key];
  if (!listItems(key).some(r => r.id === id && !r.builtIn)) throw new ApiError(404, "Unknown extension");
  getDb().delete(table).where(eq(table.id, id)).run();
}

export function resolveExtensions(ctx: Scope & { surface: Surface }) {
  function active<K extends Collection>(key: K) {
    return listItems(key).filter(r => r.enabled).map(r => ({ ...r.spec, uid: r.id }))
      .filter(s => !("surfaces" in s) || s.surfaces.includes(ctx.surface));
  }
  const plugins = resolveScoped(active("plugins"), ctx, p => p.id);
  function merged<K extends Exclude<Collection, "plugins">>(key: K) {
    type Entry = (typeof specs)[K]["_output"] & { uid: string };
    const packed = plugins.flatMap(p => (p[key] as (typeof specs)[K]["_output"][])
      .filter(s => !("surfaces" in s) || s.surfaces.includes(ctx.surface))
      .map(s => ({ ...s, ...scopeOf(p), uid: p.id + ":" + s.slug })));
    return resolveScoped([...packed, ...active(key)] as Entry[], ctx, s => s.slug);
  }
  return { tools: merged("tools"), skills: merged("skills"), hooks: merged("hooks"), commands: merged("commands"), plugins };
}
