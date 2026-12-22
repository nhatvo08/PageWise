import type { ChatPluginManifest } from "./legacy";
import type { PluginManifestV2, CustomToolSpec } from "./schemas";

// Preserve v1 naming and permission identities. A legacy MCP reference delegates
// only to an existing permission-checked connection, never to a new endpoint.
export function normalizeManifest(manifest: ChatPluginManifest | PluginManifestV2) {
  if (manifest.schemaVersion === 2) return { bundle: manifest, links: [] };
  const prefix = manifest.id + "-";
  const tools: CustomToolSpec[] = [];
  for (const item of manifest.tools) {
    if (item.kind === "mcp") continue;
    const field = item.kind === "lookup" ? "key" : "input";
    const common = {
      slug: item.name, name: item.name, description: item.description,
      scope: "global" as const, confirmOnExecute: false,
      inputSchema: { type: "object" as const, required: [field], additionalProperties: false,
        properties: { [field]: { type: "string" as const, maxLength: field === "key" ? 120 : 4000 } } },
    };
    tools.push(item.kind === "lookup" ? {
      ...common, kind: "lookup", config: { entries: Object.fromEntries(item.entries.map(e => [e.key.toLowerCase(),e.value])) },
    } : { ...common, kind: "template", config: { template: item.template } });
  }
  const bundle: PluginManifestV2 = {
    ...manifest, schemaVersion: 2, scope: "global", tools, hooks: [], secrets: [],
    skills: manifest.skills.map(s => ({ ...s, slug: prefix + s.slug, scope: "global", triggers: {}, boundToolIds: [] })),
    commands: manifest.commands.map(c => ({
      ...c, slug: prefix + c.slug, skillSlug: c.skill && prefix + c.skill, mode: "prompt", steps: [],
      scope: "global", surfaces: manifest.surfaces, runtimeOverrides: {},
      argsSchema: { type: "object", additionalProperties: false, required: [], properties: {} },
    })),
  };
  return { bundle, links: manifest.tools.filter(t => t.kind === "mcp") };
}
