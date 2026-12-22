import type { SandboxWorkspaceBridge } from "@/lib/ai/fallback-tools";
import type { CustomToolSpec, Scope, Step } from "../schemas";
import { cliReceipt, runCli } from "./cli-engine";
import { runHttp } from "./http-engine";
import { runScript } from "./js-sandbox-engine";
import { buildInputSchema } from "./schema-builder";
import { render, substitute } from "./template";

export type EngineContext = Scope & {
  tools?: CustomToolSpec[];
  logs?: string[];
  workspace?: SandboxWorkspaceBridge;
  dryRun?: boolean;
  prompt?: (text: string) => Promise<string>;
  mcp?: (name: string, args: Record<string,unknown>) => Promise<unknown>;
  progress?: (step: Step, index: number, total: number) => void;
  budget?: { remaining: number };
  around?: (slug: string, args: unknown, call: (input: unknown) => Promise<unknown>) => Promise<unknown>;
};
export function isCard(value: unknown): value is { __pwActionCard: unknown } {
  return !!value && typeof value === "object" && cliReceipt in value && "__pwActionCard" in value;
}
export async function runWorkflow(steps: Step[], input: unknown, ctx: EngineContext, depth = 0): Promise<unknown> {
  if (depth >= 6) throw new Error("Workflow recursion limit");
  const budget = ctx.budget ?? { remaining: 48 };
  const results: Record<string,{ output: unknown }> = {};
  let output: unknown;
  for (let i = 0; i < steps.length; i++) {
    if (--budget.remaining < 0) throw new Error("Workflow step limit");
    const step = steps[i];
    ctx.progress?.(step, i + 1, steps.length);
    const data = { input, steps: results, args: input };
    if (step.kind === "branch") {
      const value = substitute(step.condition, data);
      const match = step.equals === undefined ? !!value : JSON.stringify(value) === JSON.stringify(step.equals);
      const next = match ? step.then : step.else;
      if (next) {
        const target = steps.findIndex(s => s.id === next);
        if (target <= i) throw new Error("Invalid branch");
        i = target - 1;
      }
      continue;
    } else if (step.kind === "js_transform") {
      output = runScript(step.code, data, ctx.logs, 2000, ctx.workspace);
    } else if (step.kind === "sub_prompt") {
      if (ctx.dryRun || !ctx.prompt) throw new Error("Sub-prompt requires live chat");
      output = await ctx.prompt(render(step.prompt, data));
    } else {
      const tool = ctx.tools?.find(t => t.slug === step.tool);
      if (!tool) throw new Error("Unavailable tool: " + step.tool);
      const args = substitute(step.args, data);
      const call = (input: unknown) => executeTool(tool, input, { ...ctx, budget }, depth + 1);
      output = ctx.around ? await ctx.around(step.tool, args, call) : await call(args);
      if (isCard(output)) return output;
    }
    if (JSON.stringify(output)?.length > 512000) throw new Error("Step output too large");
    results[step.id] = { output };
  }
  return output;
}

export async function executeTool(spec: CustomToolSpec, raw: unknown, ctx: EngineContext = {}, depth = 0): Promise<unknown> {
  const args = buildInputSchema(spec.inputSchema).parse(raw);
  const data = { ...args, args, input: args.input ?? args };
  switch (spec.kind) {
    case "lookup": {
      const key = String(args.key);
      if (!Object.hasOwn(spec.config.entries, key)) throw new Error("Unknown key");
      return spec.config.entries[key];
    }
    case "template": return render(spec.config.template, data);
    case "http": return runHttp(spec.config, data, ctx, ctx.dryRun);
    case "js_sandbox": return runScript(spec.config.code, args, ctx.logs, spec.config.timeoutMs, ctx.workspace);
    case "workflow": return runWorkflow(spec.config.steps, args, ctx, depth);
    case "cli":
      if (ctx.dryRun) throw new Error("CLI cannot run in tests");
      return runCli(spec, args);
    case "mcp":
      if (!ctx.mcp || ctx.dryRun) throw new Error("MCP requires a connected chat tool");
      return ctx.mcp(spec.config.tool, args);
  }
}
