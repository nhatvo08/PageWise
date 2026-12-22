import { ApiError } from "@/shared/api/route-handler";
import type { Scope } from "./schemas";

type Scoped = Scope & { scope: string };
export function scopeOf(item: Scoped) {
  const projectId = item.scope === "project" ? item.projectId : null;
  const assistantId = item.scope === "assistant" ? item.assistantId : null;
  if (item.scope !== "global" && !projectId && !assistantId) throw new ApiError(400, "Missing scope ID");
  return { scope: item.scope, projectId, assistantId };
}
export function inScope(item: Scoped, ctx: Scope) {
  return item.scope === "global" ||
    (item.scope === "project" && !!ctx.projectId && item.projectId === ctx.projectId) ||
    (item.scope === "assistant" && !!ctx.assistantId && item.assistantId === ctx.assistantId);
}
export function resolveScoped<T extends Scoped>(items: T[], ctx: Scope, key: (t: T) => string) {
  const weight = (item: T) => ["global","project","assistant"].indexOf(item.scope);
  const sorted = items.filter(i => inScope(i, ctx)).sort((a,b) => weight(a) - weight(b));
  return [...new Map(sorted.map(i => [key(i), i])).values()];
}
