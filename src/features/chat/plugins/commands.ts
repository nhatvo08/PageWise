import { createRegistry, type SlashCommandPlugin } from "@/core";
import { renderPluginTemplate, type ChatPluginManifest } from "./manifest";

export interface PluginCommand {
  argsSchema?: import("@/features/chat-extensions").InputSchema;
  slug: string;
  name: string;
  description: string;
  skill?: string;
  promptTemplate?: string;
}

// Send only the command palette to composers. Skill bodies and lookup tables stay server-side.
export function pluginCommands(manifest: ChatPluginManifest): PluginCommand[] {
  const prefix = manifest.id + "-";
  return [
    ...manifest.commands.map((cmd) => ({
      ...cmd, slug: prefix + cmd.slug, skill: cmd.skill && prefix + cmd.skill,
    })),
    ...manifest.skills.map(({ slug, name, description }) => ({
      slug: prefix + slug, name, description, skill: prefix + slug,
    })),
  ];
}

export function buildPluginCommands(commands: PluginCommand[]) {
  const registry = createRegistry<PluginSlashCommand>("workspace-plugin-commands");
  for (const { slug, name, description, skill, promptTemplate, argsSchema } of commands) {
    if (registry.has("plugin:" + slug)) continue;
    const command = {
      argsSchema,
      id: "plugin:" + slug,
      command: "/" + slug,
      labelVi: name,
      labelEn: name,
      descVi: description,
      descEn: description,
      buildPrompt: (input: string) => {
        if (argsSchema) return ("/" + slug + " " + input).trim();
        const prompt = promptTemplate ? renderPluginTemplate(promptTemplate, input) : input;
        return skill ? `[Skill: /${skill}] ${prompt}`.trim() : prompt;
      },
    };
    registry.register(command);
  }
  return [...registry.list()];
}

export type PluginSlashCommand = Omit<SlashCommandPlugin, "buildPrompt" | "runtimePatch"> & {
  buildPrompt: (input: string) => string;
};
