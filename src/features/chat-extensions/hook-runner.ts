import { chatHookRegistry, type ChatHookEvent, type ChatHookResult } from "@/core";
import type { ChatHookSpec } from "./schemas";
import { runScript } from "./engines/js-sandbox-engine";

export class HookConfirmation extends Error {
  constructor(message: string, readonly toolName: string, readonly input: unknown) { super(message); }
}

export function boundedMatch(pattern: string, text: string) {
  try {
    return !!runScript("return new RegExp(args.pattern,'i').test(args.text)", { pattern, text: text.slice(0,32000) }, [], 100);
  } catch { return false; }
}
export async function runChatHooks(hooks: ChatHookSpec[], event: ChatHookEvent, value: unknown,
  ctx: { tool?: string; command?: string } = {}): Promise<ChatHookResult> {
  const list = hooks.filter(h => h.event === event).map(h => ({
    priority: h.priority,
    run: async (current: unknown): Promise<ChatHookResult> => {
      const { matcher, config, actionKind } = h;
      if ((matcher.tool && matcher.tool !== ctx.tool) ||
          (matcher.command && matcher.command.replace(/^\//, "") !== ctx.command) ||
          (matcher.regex && !boundedMatch(matcher.regex, typeof current === "string" ? current : JSON.stringify(current))))
        return { value: current };
      if (actionKind === "block_or_confirm") return config.confirm
        ? { value: current, confirm: config.text } : { value: current, blocked: config.text };
      if (actionKind === "prompt_inject") return { value: typeof current === "string"
        ? [current, config.text].join("\n") : { value: current, context: config.text } };
      return { value: runScript(config.code!, current, [], 1750) };
    },
  }));
  const ordered = [...list, ...chatHookRegistry.filter(h => h.event === event)].sort((a,b) => a.priority - b.priority);
  let confirm: string | undefined;
  let continueWithFeedback: string | undefined;
  for (const hook of ordered) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([hook.run(value), new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Hook timeout")), 2000);
      })]);
      if (result.blocked) return result;
      if (result.confirm) confirm = result.confirm;
      if (result.continueWithFeedback && !continueWithFeedback) {
        continueWithFeedback = result.continueWithFeedback.slice(0, 1500);
      }
      value = result.value;
    } catch { /* Faulty optional hooks are isolated to this event. */ }
    finally { clearTimeout(timer); }
  }
  return { value, confirm, ...(continueWithFeedback ? { continueWithFeedback } : {}) };
}
