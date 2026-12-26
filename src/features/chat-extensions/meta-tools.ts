import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { openAiSafeRecord } from "@/lib/ai/json-schema-compat";
import { kinds, type ExtensionAction, type TestReport } from "./actions";
import { executeTool, type EngineContext } from "./engines/workflow-engine";
import { getPreferences, identity, listItems, resolveExtensions, saveItem, securityTier } from "./service";
import { listSecrets } from "./secrets-service";
import { getDb, schema } from "@/db";
import { chatPluginManifest } from "./legacy";
import { safeJsonParse } from "@/lib/utils";
import { normalizeManifest } from "./normalize";
import { collection, customToolSpec, specs, type Collection, type Scope } from "./schemas";
import { buildInputSchema } from "./engines/schema-builder";
import { render } from "./engines/template";
import type { PluginSurface } from "./legacy";

type Context = Scope & { surface: PluginSurface };
const draftInput = z.object({ draft: openAiSafeRecord(z.unknown()), sampleArgs: openAiSafeRecord(z.unknown()).optional() });
export async function testDraft(raw: unknown, sampleArgs: unknown, ctx: EngineContext = {}): Promise<TestReport> {
  const start = Date.now();
  const logs: string[] = [];
  const validationErrors: string[] = [];
  let output: unknown = null;
  try {
    const spec = customToolSpec.parse(raw);
    const files = new Map<string,string>();
    const workspace = {
      list: () => [...files.keys()],
      readText: (path: string) => {
        if (!files.has(path)) throw new Error("Dry-run file not found");
        return files.get(path)!;
      },
      writeOutput: (fileName: string, text: string) => {
        if (files.size >= 5 || text.length > 100000) throw new Error("Dry-run output limit");
        files.set(fileName, text);
        return { fileName, size: text.length, url: "" };
      },
    };
    output = await executeTool(spec, sampleArgs, { ...ctx, dryRun: true, logs, workspace });
  } catch (error) {
    validationErrors.push(error instanceof Error ? error.message.slice(0,1500) : "Test failed");
  }
  return { ok: !validationErrors.length, output, logs, validationErrors, durationMs: Date.now() - start };
}

const guidance: Record<Collection,string> = {
  tools: "kind and config. js_sandbox {code: function body using args and return}, lookup {entries}, template {template}, http {url,allowedDomains,method,headers,query,body,jsonPath,mock}, cli {command,args:string[]}, workflow {steps}. Provide inputSchema (JSON Schema object). Use {{secret.KEY}} only in HTTP. Test first.",
  skills: "instructionsMarkdown, references [{path,content}], boundToolIds, triggers {keywords,regex,fileKinds,projectIds,assistantIds}.",
  commands: "argsSchema (JSON Schema object), mode prompt with promptTemplate using {{input}} or {{args.key}}, or workflow with steps. Steps have id, kind (tool_call with tool slug and args, js_transform with code, branch with condition/equals/then/else, sub_prompt with prompt). Use {{input.key}}, {{steps.id.output}}. Optional skillSlug, runtimeOverrides {providerId,model,enabledTools}.",
  hooks: "event before_send|before_tool_call|after_tool_call|after_response, matcher {tool,command,regex}, actionKind js_sandbox|prompt_inject|block_or_confirm, config {code,text,confirm}, priority.",
  plugins: "schemaVersion 2, id instead of slug, version x.y.z, tools, skills, commands, hooks, secrets [{key,allowedDomains}]. Values are forbidden.",
};
export function buildMetaTools(ctx: Context): ToolSet {
  if (!getPreferences().metaTools) return {};
  const catalog = resolveExtensions(ctx);
  function scoped(draft: Record<string,unknown>) {
    return { ...draft, projectId: draft.scope === "project" ? ctx.projectId : undefined,
      assistantId: draft.scope === "assistant" ? ctx.assistantId : undefined };
  }
  const tests = new Map<string,TestReport>();
  const engine = { tools: catalog.tools };
  const legacy = getDb().select().from(schema.chatPlugins).all().flatMap(row => {
    if (!row.enabled || row.schemaVersion !== 1) return [];
    const parsed = chatPluginManifest.safeParse(safeJsonParse(row.manifestJson, null));
    if (!parsed.success || !parsed.data.surfaces.includes(ctx.surface)) return [];
    const { bundle, links } = normalizeManifest(parsed.data);
    return [{ id: bundle.id, name: bundle.name, tools: [...bundle.tools.map(t => "plugin_" + bundle.id + "_" + t.slug),
      ...links.map(t => t.name)], skills: bundle.skills.map(s => s.slug), commands: bundle.commands.map(c => c.slug) }];
  });
  const tools: ToolSet = {
    inspect_chat_extensions: tool({
      description: "List active extensions, schemas and available secret names. Never ask for raw values.",
      inputSchema: z.object({}),
      execute: async () => ({
        ...Object.fromEntries(Object.entries(catalog).map(([k, items]) => [k, items.map(i => ({
          slug: "slug" in i ? i.slug : i.id, name: i.name, description: i.description,
          ...("inputSchema" in i ? { inputSchema: i.inputSchema } : {}),
        }))])),
        secrets: listSecrets(ctx).map(s => s.key),
        legacy,
      }),
    }),
    test_custom_tool_draft: tool({
      description: "Test draft with sampleArgs without live side effects. Repair failures before proposing. " + guidance.tools,
      inputSchema: draftInput,
      execute: async ({ draft, sampleArgs }) => {
        const report = await testDraft(draft, sampleArgs ?? {}, engine);
        const parsed = customToolSpec.safeParse(scoped(draft));
        if (parsed.success) tests.set(JSON.stringify(parsed.data), report);
        return report;
      },
    }),
  };
  for (const key of collection.options) {
    tools["propose_" + kinds[key]] = tool({
      description: "Propose draft with slug, name, description, optional scope global/project/assistant. " + guidance[key],
      inputSchema: draftInput,
      execute: async ({ draft, sampleArgs }) => {
        if ((draft.scope === "project" && !ctx.projectId) || (draft.scope === "assistant" && !ctx.assistantId))
          return { ok: false, validationErrors: ["The current turn has no matching scope"] };
        const parsed = specs[key].safeParse(scoped(draft));
        if (!parsed.success) return { ok: false, validationErrors: parsed.error.issues };
        const spec = parsed.data;
        const existing = listItems(key).find(row => identity(row.spec) === identity(spec));
        if (existing?.builtIn) return { ok: false, error: "Built-in skill" };
        const tier = securityTier(spec, catalog.tools);
        let test = tests.get(JSON.stringify(spec));
        if ("kind" in spec && (sampleArgs || (!test && tier === "safe"))) {
          test = await testDraft(spec, sampleArgs ?? {}, engine);
        }
        if ("mode" in spec && tier === "safe") {
          if (spec.mode === "workflow") {
            test = await testDraft({ ...spec, kind: "workflow", inputSchema: spec.argsSchema,
              config: { steps: spec.steps } }, sampleArgs ?? {}, engine);
          } else {
            const validationErrors = [];
            let output;
            try {
              const args = buildInputSchema(spec.argsSchema).parse(sampleArgs ?? {});
              output = render(spec.promptTemplate, { ...args, args, input: args.input ?? "" });
            } catch (err) { validationErrors.push(String(err).slice(0,1000)); }
            test = { ok: !validationErrors.length, output, validationErrors, durationMs: 0, logs: [] };
          }
        }
        const card: ExtensionAction = { kind: kinds[key], spec, previous: existing?.spec, tier, test };
        // Never silently replace an approved network/CLI tool or attach unreviewed hooks.
        const safe = tier === "safe" && (!existing || securityTier(existing.spec, catalog.tools) === "safe")
          && (key === "skills" || ((key === "tools" || key === "commands") && test?.ok))
          && !("boundToolIds" in spec && spec.boundToolIds.length)
          && !("mode" in spec && Object.keys(spec.runtimeOverrides).length);
        if (safe && getPreferences().autoApproveSafe && getPreferences().metaTools) {
          saveItem(key, spec, true, existing?.id);
          return { ok: true, activated: true, available: "next turn", test };
        }
        return { ok: true, requiresApproval: true, __pwActionCard: card };
      },
    });
  }
  return tools;
}
