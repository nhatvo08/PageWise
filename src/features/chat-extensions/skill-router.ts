import type { Scope, SkillSpec } from "./schemas";
import { boundedMatch } from "./hook-runner";

export function runSkillAutoRouter(skills: SkillSpec[], ctx: Scope & {
  userRequest: string; fileKinds?: string[]; skillSlug?: string | null;
}) {
  const text = ctx.userRequest.toLowerCase();
  const active = skills.filter(({ slug, triggers: t }) =>
    slug === ctx.skillSlug || text.includes('"' + slug + '"') ||
    new RegExp("/" + slug + "(?![a-z0-9_-])").test(text) ||
    t.keywords?.some(k => text.includes(k.toLowerCase())) ||
    (t.regex && boundedMatch(t.regex, text)) ||
    t.fileKinds?.some(k => ctx.fileKinds?.includes(k.toLowerCase())) ||
    (ctx.projectId && t.projectIds?.includes(ctx.projectId)) ||
    (ctx.assistantId && t.assistantIds?.includes(ctx.assistantId))
  );
  return { slugs: active.map(s => s.slug), bound: [...new Set(active.flatMap(s => s.boundToolIds))] };
}
