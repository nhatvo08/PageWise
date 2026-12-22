import { z } from "zod";

const slug = z.string().regex(/^[a-z][a-z0-9-]{0,29}$/);
const name = z.string().trim().min(1).max(100);
const description = z.string().trim().min(1).max(300);
const toolName = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);
const toolSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("lookup"),
    name: toolName,
    description,
    entries: z.array(z.strictObject({
      key: z.string().trim().min(1).max(120),
      value: z.string().trim().min(1).max(4000),
    })).min(1).max(200).refine(
      (items) => new Set(items.map((item) => item.key.toLowerCase())).size === items.length,
      "Duplicate lookup key"
    ),
  }),
  z.strictObject({
    kind: z.literal("template"),
    name: toolName,
    description,
    template: z.string().max(4000).includes("{{input}}"),
  }),
  z.strictObject({
    kind: z.literal("mcp"),
    name: z.string().regex(/^mcp_[a-zA-Z0-9_]{1,60}$/),
    description,
  }),
]);

export const chatPluginId = z.string().regex(/^[a-z][a-z0-9]{0,15}$/);
export const pluginSurface = z.enum(["standalone", "reader"]);
export const MAX_PLUGIN_BYTES = 128 * 1024;

export const chatPluginManifest = z.strictObject({
  schemaVersion: z.literal(1),
  id: chatPluginId,
  name,
  version: z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/),
  description,
  surfaces: z.array(pluginSurface).min(1).max(2).default(["standalone", "reader"]),
  tools: z.array(toolSchema).max(8).default([]),
  skills: z.array(z.strictObject({
    slug,
    name,
    description,
    instructionsMarkdown: z.string().trim().min(1).max(12000),
    references: z.array(z.strictObject({
      path: z.string().trim().min(1).max(200),
      content: z.string().max(16000),
    })).max(8).default([]),
  })).max(6).default([]),
  commands: z.array(z.strictObject({
    slug,
    name,
    description,
    promptTemplate: z.string().trim().min(1).max(4000),
    skill: slug.optional(),
  })).max(12).default([]),
}).superRefine((manifest, ctx) => {
  const { tools, skills, commands, surfaces } = manifest;
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  const unique = (values: string[]) => new Set(values).size === values.length;
  if (!tools.length && !skills.length && !commands.length) issue("Empty plugin");
  if (!unique(surfaces)) issue("Duplicate surface");
  if (!unique(tools.map((t) => t.name))) issue("Duplicate tool");
  if (!unique([...skills, ...commands].map((s) => s.slug))) issue("Duplicate skill or command");
  for (const skill of skills) {
    if (!unique(skill.references.map((ref) => ref.path.toLowerCase()))) issue("Duplicate reference");
  }
  for (const cmd of commands) {
    if (cmd.skill && !skills.some((s) => s.slug === cmd.skill)) issue("Unknown skill " + cmd.skill);
  }
  if (new TextEncoder().encode(JSON.stringify(manifest)).length > MAX_PLUGIN_BYTES) {
    issue("Plugin exceeds 128 KiB");
  }
});

export type ChatPluginManifest = z.infer<typeof chatPluginManifest>;
export type PluginSurface = z.infer<typeof pluginSurface>;
export interface InstalledChatPlugin {
  manifest: ChatPluginManifest;
  enabled: boolean;
  updatedAt: number;
}

export function pluginToolName(id: string, tool: ChatPluginManifest["tools"][number]) {
  return tool.kind === "mcp" ? tool.name : `plugin_${id}_${tool.name}`;
}

export function renderPluginTemplate(template: string, input: string) {
  return template.includes("{{input}}")
    ? template.replaceAll("{{input}}", () => input)
    : [template, input].filter(Boolean).join("\n\n");
}
