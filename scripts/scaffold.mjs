#!/usr/bin/env node
/**
 * PageWise Scaffold CLI
 *
 * Usage:
 *   npm run scaffold:ai-task -- <group> <task-id>
 *   npm run scaffold:feature -- <feature-name>
 *   npm run scaffold:tool -- <feature-name> <tool-name>
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const [, , kind, arg1, arg2] = process.argv;

function fail(message) {
  console.error(`[scaffold] Error: ${message}`);
  process.exit(1);
}

function assertSlug(value, label) {
  if (!value || !/^[a-z][a-z0-9-]*$/.test(value)) {
    fail(`${label} must be lowercase kebab-case (e.g. "study-plan"). Got: "${value ?? ""}"`);
  }
}

function toPascal(slug) {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function toCamel(slug) {
  const pascal = toPascal(slug);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

function writeIfMissing(filePath, content) {
  if (fs.existsSync(filePath)) {
    fail(`File already exists: ${path.relative(ROOT, filePath)}`);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
  console.log(`[scaffold] Created ${path.relative(ROOT, filePath)}`);
}

if (kind === "feature") {
  assertSlug(arg1, "feature-name");
  const dir = path.join(ROOT, "src", "features", arg1);
  if (fs.existsSync(dir)) {
    fail(`Feature directory already exists: src/features/${arg1}`);
  }
  const pascal = toPascal(arg1);
  const camel = toCamel(arg1);

  writeIfMissing(
    path.join(dir, "schemas.ts"),
    `import { z } from "zod";

export const ${camel}ItemSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
});

export type ${pascal}Item = z.infer<typeof ${camel}ItemSchema>;
`
  );

  writeIfMissing(
    path.join(dir, "api.ts"),
    `import { apiFetch } from "@/shared/api/http-client";
import type { ${pascal}Item } from "./schemas";

export async function fetch${pascal}Items(): Promise<${pascal}Item[]> {
  return apiFetch<${pascal}Item[]>("/api/${arg1}");
}
`
  );

  writeIfMissing(
    path.join(dir, "service.ts"),
    `import type { ${pascal}Item } from "./schemas";

export function list${pascal}Items(): ${pascal}Item[] {
  return [];
}
`
  );

  writeIfMissing(
    path.join(dir, "index.ts"),
    `export { ${camel}ItemSchema, type ${pascal}Item } from "./schemas";
export { fetch${pascal}Items } from "./api";
`
  );

  writeIfMissing(
    path.join(dir, "server.ts"),
    `export { ${camel}ItemSchema, type ${pascal}Item } from "./schemas";
export { list${pascal}Items } from "./service";
`
  );

  const modules = path.join(ROOT, "src", "features", "settings", "modules");
  const moduleName = "feature_" + arg1.replaceAll("-", "_");
  const display = arg1.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  writeIfMissing(
    path.join(modules, `${arg1}.ts`),
    `import { featureShortcut, labels, section } from "../feature-fields";

export const ${moduleName} = section("feature-${arg1}", "knowledge", 55,
  labels("${display}", "${display}", "Tùy chỉnh ${display}.", "Customize ${display}."), {
    "pin.feature-${arg1}": featureShortcut("${display}"),
  });
`
  );
  fs.appendFileSync(path.join(modules, "index.ts"), `export { ${moduleName} } from "./${arg1}";\n`);

  writeIfMissing(
    path.join(ROOT, "evals", "suites", `${arg1}.eval.ts`),
    `import { clampScore, type EvalSuite } from "../core";

export const ${camel}EvalSuite: EvalSuite = {
  id: "feature-${arg1}",
  name: "${display} Feature Eval",
  pillar: "functional",
  minTier: "quick",
  description: "TODO: verify key quality gates and metrics for ${arg1}.",

  async run() {
    const start = performance.now();
    return {
      suiteId: this.id,
      name: this.name,
      pillar: this.pillar,
      minTier: this.minTier,
      status: "pass",
      durationMs: Math.round(performance.now() - start),
      score: clampScore(100),
      metrics: [],
      gates: [
        {
          id: "feature.${arg1}.smoke",
          label: "${display} eval check implemented",
          passed: true,
          severity: "soft",
          details: "Replace this stub with real domain assertions.",
        },
      ],
    };
  },
};
`
  );
  console.log(`[scaffold] Feature "${arg1}" ready. Add vi/en labels for UI, register evals/suites/${arg1}.eval.ts in evals/suites/index.ts, and for AI run npm run scaffold:ai-task -- <group> <task-id>.`);
} else if (kind === "ai-task") {
  assertSlug(arg1, "group");
  if(!arg2 || !/^[a-z][A-Za-z0-9-]*$/.test(arg2))fail("Use a camelCase or kebab-case task ID.");
  const dir=path.join(ROOT,"src/features/settings/ai-tasks");
  const index=path.join(dir,"index.ts");
  const catalog=fs.readFileSync(index,"utf8");
  const groups=fs.readFileSync(path.join(dir,"groups.ts"),"utf8");
  if(!new RegExp('["\']?id["\']?\\s*:\\s*["\']'+arg1+'["\']').test(groups))fail("Register this group in groups.ts first.");
  const id=arg2;
  const name="task"+toPascal(id);
  const marker="const builtins = [";
  if(!catalog.includes(marker))fail("Cannot locate built-in task list.");
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith(".ts"))){
    const source=fs.readFileSync(path.join(dir,file),"utf8");
    if(source.includes('"'+id+'"')||source.includes('const '+name+' ='))fail("Task ID already used.");
  }
  writeIfMissing(path.join(dir,id+"-task.ts"),`import {defineAiTask} from "@/core";

export const ${name} = defineAiTask({
  id: "${id}", group: "${arg1}", version: 1, order: 100,
  labelVi: "Tác vụ ${id}", labelEn: "${id}",
  descVi: "Cấu hình ${id}", descEn: "Configure ${id}", keywords: "${id}",
  defaultRole: "chat", kind: "text", scopes: ["global", "course", "document"],
  capabilities: {supportsReasoning:true, supportsFallback:true},
  recommendedDefaults: {temperature:0.3},
  taskParams: [{
    key: "length", type: "number", tier:"advanced", min:1, max:20, step:1, defaultValue:3,
    labelVi:"Độ dài", labelEn:"Length", descVi:"Số đoạn văn", descEn:"Number of paragraphs",
  }],
});
`);
  const entry='import { '+name+' } from "./'+id+'-task";\nexport { '+name+' };\n';
  fs.writeFileSync(index,entry+catalog.replace(marker,marker+name+", "), "utf8");
  console.log("[scaffold] Use resolveAiTaskRuntime or runAiTaskWithFallback from @/features/settings/server.");
} else if (kind === "tool") {
  assertSlug(arg1, "feature-name");
  assertSlug(arg2, "tool-name");
  const featureDir = path.join(ROOT, "src", "features", arg1);
  if (!fs.existsSync(featureDir)) {
    fail(`Feature "${arg1}" does not exist. Create it first with scaffold:feature.`);
  }
  const camel = toCamel(arg2);
  const filePath = path.join(featureDir, "tools", `${arg2}.tool.ts`);

  writeIfMissing(
    filePath,
    `import { z } from "zod";
import type { ToolPlugin } from "@/core";

export const ${camel}ToolInputSchema = z.object({
  query: z.string().min(1),
});

export const ${camel}ToolPlugin: ToolPlugin = {
  id: "${arg1}.${arg2}",
  scopes: ["reader"],
  description: "TODO: describe what ${arg2} does for the agent.",
  order: 100,
  build: () => ({
    // Return Vercel AI SDK tool definition(s) here.
  }),
};
`
  );

  console.log(
    `[scaffold] Tool plugin "${arg1}.${arg2}" ready. Register it via aiToolRegistry.register(${camel}ToolPlugin) from a server module.`
  );
} else {
  fail('Unknown command. Use "scaffold:ai-task -- <group> <task-id>", "scaffold:feature -- <name>" or "scaffold:tool -- <feature> <tool-name>".');
}
