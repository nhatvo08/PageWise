import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { buildScopedTools, createRegistry, type ToolPlugin } from "@/core";
import type { ChatSkillItem } from "../skills-presets";
import { listChatSkills } from "../skills-service";
import { buildSkillAgentTools, buildSkillsSummaryPrompt } from "../skills-tools";
import { listChatPlugins } from "./service";
import {
  pluginToolName, renderPluginTemplate, type PluginSurface, type ChatPluginManifest,
} from "./manifest";

function buildTools(manifest: ChatPluginManifest, mcp: ToolSet): ToolSet {
  const tools: ToolSet = {};
  for (const spec of manifest.tools) {
    const key = pluginToolName(manifest.id, spec);
    const description = `[${manifest.name}] ${spec.description}`;
    if (spec.kind === "mcp") {
      // Preserve original name, input schema, executor and permission identity.
      if (Object.hasOwn(mcp, key)) {
        const original = mcp[key];
        const hint = typeof original.description === "string" ? original.description : "";
        tools[key] = Object.assign({}, original, { description: [hint, description].join("\n") });
      }
    } else if (spec.kind === "lookup") {
      const entries = new Map(spec.entries.map(({ key, value }) => [key.toLowerCase(), value]));
      tools[key] = tool({
        description,
        inputSchema: z.object({ key: z.string().trim().min(1).max(120) }),
        execute: async ({ key }) => {
          const value = entries.get(key.trim().toLowerCase());
          return value === undefined ? { ok: false, error: "Unknown key" } : { ok: true, value };
        },
      });
    } else {
      tools[key] = tool({
        description,
        inputSchema: z.object({ input: z.string().max(4000) }),
        execute: async ({ input }) => ({ ok: true, text: renderPluginTemplate(spec.template, input) }),
      });
    }
  }
  return tools;
}

export async function buildChatPluginRuntime(args: {
  surface: PluginSurface;
  projectId?: string | null;
  locale: "vi" | "en";
  userRequest: string;
  allowTools: boolean;
  mcp: ToolSet;
}) {
  const { surface, projectId, locale, userRequest, allowTools, mcp } = args;
  // Never register workspace data in process-global registries.
  const registry = createRegistry<ToolPlugin>("workspace-plugin-tools");
  const skills = listChatSkills({ projectId });
  const occupied = new Set(skills.map((skill) => skill.slug));
  for (const { manifest, updatedAt } of listChatPlugins(surface)) {
    registry.register({
      id: manifest.id,
      scopes: manifest.surfaces,
      description: manifest.description,
      build: () => buildTools(manifest, mcp),
    });
    for (const spec of manifest.skills) {
      const slug = manifest.id + "-" + spec.slug;
      if (occupied.has(slug)) continue;
      const skill: ChatSkillItem = {
        ...spec, slug, id: "plugin:" + slug, icon: "puzzle", category: manifest.name,
        enabled: true, toolPresets: {}, scope: "global", projectId: null,
        isBuiltIn: false, isCustomized: false, createdAt: updatedAt, updatedAt,
      };
      skills.push(skill);
    }
  }
  const activeSkillSlugs = skills.filter(({ slug }) =>
    userRequest.includes(`"${slug}"`) ||
    new RegExp("/" + slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![a-z0-9_-])", "i").test(userRequest)
  ).map((skill) => skill.slug);
  const pluginTools = allowTools ? await buildScopedTools<object, ToolSet>(surface, {}, registry) : {};
  return {
    skillsSummaryBlock: buildSkillsSummaryPrompt({ skills, activeSkillSlugs, locale, allowTools }),
    tools: {
      ...(allowTools ? mcp : {}),
      ...pluginTools,
      ...(allowTools && skills.length ? buildSkillAgentTools({ projectId, locale, skills }) : {}),
    },
    priorityTools: Object.keys(pluginTools),
  };
}
