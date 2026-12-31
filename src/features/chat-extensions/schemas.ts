import { z } from "zod";
import { chatPluginManifest, pluginSurface } from "./legacy";

const slug = z.string().regex(/^[a-z][a-z0-9_-]{0,47}$/).refine(s => s !== "constructor");
const name = z.string().trim().min(1).max(120);
const fieldName = z.string().regex(/^[a-zA-Z_][\w-]{0,79}$/).refine(s => !["constructor","__proto__","prototype"].includes(s));
const description = z.string().max(1000).default("");
const surfaces = z.array(pluginSurface).min(1).max(2).default(["standalone", "reader"]);
const domains = z.array(z.string().trim().toLowerCase().regex(/^(?:[a-z0-9][a-z0-9.-]*|\[::1\])$/)).min(1).max(20);
const strings = z.record(z.string(), z.string()).default({});
const scoped = {
  scope: z.enum(["global", "project", "assistant"]).default("global"),
  projectId: z.string().nullish(), assistantId: z.string().nullish(),
};
const base = { slug, name, description, ...scoped };
export const field = z.strictObject({
  type: z.enum(["string", "number", "integer", "boolean", "array", "object", "null"]),
  description: z.string().optional(), enum: z.array(z.json()).min(1).optional(),
  default: z.json().optional(), minimum: z.number().optional(), maximum: z.number().optional(),
  minLength: z.int().nonnegative().optional(), maxLength: z.int().nonnegative().optional(),
  items: z.json().optional(), properties: z.record(fieldName, z.json()).optional(),
  required: z.array(fieldName).optional(), additionalProperties: z.boolean().optional(),
});
export const inputSchema = z.strictObject({
  type: z.literal("object").default("object"),
  properties: z.record(fieldName, field).default({}),
  required: z.array(fieldName).default([]), additionalProperties: z.boolean().default(false),
}).refine(s => s.required.every(k => Object.hasOwn(s.properties, k)), "Unknown required field").prefault({});
export type InputSchema = z.infer<typeof inputSchema>;

export const step = z.discriminatedUnion("kind", [
  z.object({ id: slug, kind: z.literal("js_transform"), code: z.string().min(1).max(25000) }),
  z.object({ id: slug, kind: z.literal("tool_call"), tool: slug, args: z.record(z.string(), z.json()).default({}) }),
  z.object({ id: slug, kind: z.literal("sub_prompt"), prompt: z.string().min(1).max(12000) }),
  z.object({ id: slug, kind: z.literal("branch"), condition: z.string().min(1),
    equals: z.json().optional(), then: slug, else: slug.optional() }),
]);
const steps = z.array(step).max(24).refine(list => {
  const ids = list.map(s => s.id);
  return new Set(ids).size === list.length && list.every((s, i) => s.kind !== "branch" ||
    (ids.indexOf(s.then) > i && (!s.else || ids.indexOf(s.else) > i)));
}, "Steps require unique ids and forward branches");
export type Step = z.infer<typeof step>;

const common = { ...base, inputSchema, confirmOnExecute: z.boolean().default(true) };
const timeoutMs = z.int().min(100).max(30000).optional();
export const customToolSpec = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("lookup"), config: z.strictObject({
    entries: z.record(z.string(), z.string()),
  }) }),
  z.object({ ...common, kind: z.literal("template"), config: z.strictObject({ template: z.string().min(1) }) }),
  z.object({ ...common, kind: z.literal("http"), config: z.strictObject({
    url: z.string().regex(/^https?:\/\//), method: z.enum(["GET","POST","PUT","PATCH","DELETE"]).default("GET"),
    headers: strings, query: strings, body: z.string().optional(), allowedDomains: domains,
    jsonPath: z.string().optional(), timeoutMs, mock: z.json().optional(),
  }) }),
  z.object({ ...common, kind: z.literal("js_sandbox"), config: z.strictObject({
    code: z.string().min(1).max(25000), timeoutMs,
  }) }),
  z.object({ ...common, kind: z.literal("workflow"), config: z.strictObject({ steps: steps.refine(s => !!s.length) }) }),
  z.object({ ...common, kind: z.literal("cli"), config: z.strictObject({
    command: z.string().regex(/^[a-zA-Z0-9_-]+$/), args: z.array(z.string().max(4096)).max(64),
    timeoutMs,
  }) }),
  z.object({ ...common, kind: z.literal("mcp"), config: z.strictObject({
    tool: z.string().regex(/^mcp_\w+$/), allowedDomains: domains,
  }) }),
]);
export const customCommandSpec = z.object({
  ...base, argsSchema: inputSchema, mode: z.enum(["prompt", "workflow"]).default("prompt"),
  promptTemplate: z.string().max(12000).default(""), steps: steps.default([]),
  skillSlug: slug.nullish(), surfaces, runtimeOverrides: z.strictObject({
    providerId: z.string().optional(), model: z.string().optional(), enabledTools: z.array(z.string()).optional(),
  }).default({}),
}).refine(c => c.mode === "workflow" ? !!c.steps.length : !!c.promptTemplate.trim(), "Missing prompt or workflow");
const regex = z.string().max(256).refine(s => { try { new RegExp(s); return true; } catch { return false; } });
export const skillSpec = z.object({
  ...base, instructionsMarkdown: z.string().trim().min(1).max(32000),
  triggers: z.object({
    keywords: z.array(name).optional(), regex: regex.optional(), fileKinds: z.array(name).optional(),
    projectIds: z.array(name).optional(), assistantIds: z.array(name).optional(),
  }).default({}),
  boundToolIds: z.array(name).default([]),
  references: z.array(z.object({ path: name, content: z.string().max(16000) })).max(16).default([]),
});
export const chatHookSpec = z.object({
  ...base, event: z.enum([
    "session_start","before_send","before_step","before_tool_call","after_tool_call",
    "pre_compact","subagent_start","subagent_stop","on_stop","after_response",
  ]),
  priority: z.int().default(0),
  matcher: z.object({ tool: name.optional(), command: name.optional(), regex: regex.optional() }).default({}),
  actionKind: z.enum(["js_sandbox","prompt_inject","block_or_confirm"]),
  config: z.object({ code: z.string().max(25000).optional(), text: z.string().optional(), confirm: z.boolean().optional() }),
}).refine(h => h.actionKind === "js_sandbox" ? !!h.config.code : !!h.config.text, "Missing hook code or text");
const declaration = z.strictObject({ key: z.string().regex(/^[A-Za-z_]\w{0,79}$/), description, allowedDomains: domains });
export const secretSpec = declaration.extend({ ...scoped, value: z.string().min(1).max(8192) });
export const pluginManifestV2 = z.strictObject({
  schemaVersion: z.literal(2), id: slug, name, description, surfaces, ...scoped,
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  tools: z.array(customToolSpec).max(32).default([]), skills: z.array(skillSpec).max(32).default([]),
  commands: z.array(customCommandSpec).max(32).default([]), hooks: z.array(chatHookSpec).max(32).default([]),
  secrets: z.array(declaration).max(32).default([]),
}).refine(p => {
  const groups = [p.tools, [...p.commands, ...p.skills], p.hooks];
  return groups.some(g => g.length) && groups.every(g => new Set(g.map(i => i.slug)).size === g.length)
    && new TextEncoder().encode(JSON.stringify(p)).length <= 512 * 1024;
}, "Empty, duplicate or oversized plugin");
export const manifestSchema = z.union([chatPluginManifest, pluginManifestV2]);
export const specs = { tools: customToolSpec, commands: customCommandSpec, skills: skillSpec,
  hooks: chatHookSpec, plugins: pluginManifestV2 };
export const collection = z.enum(["tools","commands","skills","hooks","plugins"]);
export type Collection = z.infer<typeof collection>;
export type CustomToolSpec = z.infer<typeof customToolSpec>;
export type CustomCommandSpec = z.infer<typeof customCommandSpec>;
export type SkillSpec = z.infer<typeof skillSpec>;
export type ChatHookSpec = z.infer<typeof chatHookSpec>;
export type PluginManifestV2 = z.infer<typeof pluginManifestV2>;
export type Spec = z.infer<typeof specs[Collection]>;
export type ExtensionSecretDTO = Omit<z.infer<typeof secretSpec>, "value"> & { id: string; hasValue: boolean };
export type Scope = { projectId?: string | null; assistantId?: string | null };
export type Tier = "safe" | "network" | "local_shell";
export const preferences = z.object({
  autoApproveSafe: z.boolean().default(false), enableCli: z.boolean().default(false),
  metaTools: z.boolean().default(true), commands: z.array(z.string().regex(/^[\w-]+$/)).default(["git"]),
  folder: z.enum(["data", "project"]).default("data"),
});
export type Preferences = z.infer<typeof preferences>;
