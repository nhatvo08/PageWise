import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { buildExtensionRuntime, normalizeManifest, type TurnContext } from "@/features/chat-extensions/server";
import { workspaceBridge } from "../workspace-sandbox-tool";
import { runSkillAutoRouter } from "@/features/chat-extensions/server";
import { aiToolRegistry } from "@/core";
import { ensureChatPluginsRegistered } from "../register-plugins";
import { buildScopedTools, createRegistry, type ToolPlugin } from "@/core";
import type { ChatSkillItem } from "../skills-presets";
import { listChatSkills } from "../skills-service";
import { buildSkillAgentTools, buildSkillsSummaryPrompt } from "../skills-tools";
import { listChatPlugins } from "./service";
import {
  renderPluginTemplate,
} from "./manifest";

function buildTools({ bundle: manifest, links }: ReturnType<typeof normalizeManifest>, mcp: ToolSet): ToolSet {
  const tools: ToolSet = {};
  for (const spec of [...manifest.tools, ...links]) {
    const key = spec.kind === "mcp" ? spec.name : "plugin_" + manifest.id + "_" + spec.name;
    const description = `[${manifest.name}] ${spec.description}`;
    if (spec.kind === "mcp") {
      // Preserve original name, input schema, executor and permission identity.
      if (Object.hasOwn(mcp, key)) {
        const original = mcp[key];
        const hint = typeof original.description === "string" ? original.description : "";
        tools[key] = Object.assign({}, original, { description: [hint, description].join("\n") });
      }
    } else if (spec.kind === "lookup") {
      const entries = new Map(Object.entries(spec.config.entries));
      tools[key] = tool({
        description,
        inputSchema: z.object({ key: z.string().trim().min(1).max(120) }),
        execute: async ({ key }) => {
          const value = entries.get(key.trim().toLowerCase());
          return value === undefined ? { ok: false, error: "Unknown key" } : { ok: true, value };
        },
      });
    } else if (spec.kind === "template") {
      tools[key] = tool({
        description,
        inputSchema: z.object({ input: z.string().max(4000) }),
        execute: async ({ input }) => ({ ok: true, text: renderPluginTemplate(spec.config.template, input) }),
      });
    }
  }
  return tools;
}

export async function buildChatPluginRuntime(args: TurnContext) {
  const { surface, projectId, locale, userRequest, allowTools, mcp } = args;
  // Never register workspace data in process-global registries.
  const registry = createRegistry<ToolPlugin>("workspace-plugin-tools");
  const legacySkills = listChatSkills({ projectId });
  const skills = [...new Map(legacySkills.sort((a,b) => Number(a.scope === "project") - Number(b.scope === "project"))
    .map(s => [s.slug,s])).values()];
  const extensions = buildExtensionRuntime(args, () => workspaceBridge(args));
  ensureChatPluginsRegistered();
  const meta = allowTools
    ? await aiToolRegistry.require("chat-extensions.meta-tools").build({ ...args }) as ToolSet : {};
  for (const spec of extensions.catalog.skills) {
    const index = skills.findIndex(s => s.slug === spec.slug);
    if (index >= 0 && skills[index].id === spec.uid) continue;
    const item: ChatSkillItem = { ...spec, id: spec.uid, icon: "puzzle", category: "Extensions",
      enabled: true, toolPresets: {}, scope: spec.scope === "project" ? "project" : "global",
      projectId: spec.projectId ?? null, isBuiltIn: false, isCustomized: false, createdAt: 0, updatedAt: 0 };
    if (index >= 0) skills[index] = item;
    else skills.push(item);
  }
  const occupied = new Set(skills.map((skill) => skill.slug));
  for (const { manifest, updatedAt } of listChatPlugins(surface)) {
    const normalized = normalizeManifest(manifest);
    registry.register({
      id: manifest.id,
      scopes: manifest.surfaces,
      description: manifest.description,
      build: () => buildTools(normalized, mcp),
    });
    for (const spec of normalized.bundle.skills) {
      const slug = spec.slug;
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
  const routed = runSkillAutoRouter(extensions.catalog.skills, {
    ...args, userRequest: args.turn?.original ?? userRequest, skillSlug: args.turn?.parsed?.command.skillSlug,
  });
  activeSkillSlugs.push(...routed.slugs);
  if (args.turn?.parsed?.command.skillSlug) activeSkillSlugs.push(args.turn.parsed.command.skillSlug);
  const bound = routed.bound.map(id => {
    const spec = extensions.catalog.tools.find(t => t.slug === id || t.uid === id);
    return spec ? "custom_" + spec.slug : id;
  });
  return {
    extensions,
    activeSkillSlugs: [...new Set(activeSkillSlugs)],
    skillsSummaryBlock: buildSkillsSummaryPrompt({ skills, activeSkillSlugs, locale, allowTools }),
    tools: {
      ...(allowTools ? mcp : {}),
      ...pluginTools,
      ...extensions.tools,
      ...meta,
      ...(allowTools && skills.length ? buildSkillAgentTools({ projectId, locale, skills }) : {}),
    },
    priorityTools: [...bound, ...Object.keys(pluginTools), ...Object.keys(extensions.tools), ...Object.keys(meta)],
  };
}
