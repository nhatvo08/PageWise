import { createRegistry } from "../registry";

/**
 * Socket 1: AI Tools & Action Approval Registry.
 * Plug new read/write agent tools or human-in-the-loop approval handlers here
 * instead of modifying monolithic chat or standalone-chat files.
 */

export type ToolScope = "reader" | "standalone" | "course" | "vault" | "all";

export interface ToolPlugin<
  TContext = Record<string, unknown>,
  TToolMap extends Record<string, unknown> = Record<string, unknown>,
> {
  readonly id: string;
  readonly scopes: readonly ToolScope[];
  readonly description: string;
  readonly requiresApproval?: boolean;
  readonly order?: number;
  isEnabled?: (ctx: TContext) => boolean;
  build: (ctx: TContext) => TToolMap | Promise<TToolMap>;
}

export interface ActionApprovalPlugin<
  TPayload = unknown,
  TContext = Record<string, unknown>,
  TResult = unknown,
> {
  readonly id: string;
  readonly kind: string;
  readonly description: string;
  matches?: (payload: unknown) => payload is TPayload;
  execute: (payload: TPayload, ctx: TContext) => Promise<TResult> | TResult;
}

export const aiToolRegistry = createRegistry<ToolPlugin>("ai-tools");
export const actionApprovalRegistry =
  createRegistry<ActionApprovalPlugin>("action-approvals");

/**
 * Collects and merges all enabled tool maps matching the requested scope.
 */
export async function buildScopedTools<
  TContext = Record<string, unknown>,
  TToolMap extends Record<string, unknown> = Record<string, unknown>,
>(
  scope: Exclude<ToolScope, "all">,
  ctx: TContext,
  registry = aiToolRegistry
): Promise<TToolMap> {
  const plugins = [
    ...registry.filter((p) => p.scopes.includes("all") || p.scopes.includes(scope)),
  ].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

  const merged: Record<string, unknown> = {};
  for (const plugin of plugins) {
    if (plugin.isEnabled && !plugin.isEnabled(ctx as Record<string, unknown>)) {
      continue;
    }
    const built = await plugin.build(ctx as Record<string, unknown>);
    Object.assign(merged, built);
  }
  return merged as TToolMap;
}

export function findActionApprovalByKind(
  kind: string,
  registry = actionApprovalRegistry
): ActionApprovalPlugin | undefined {
  return registry.list().find((handler) => handler.kind === kind);
}
