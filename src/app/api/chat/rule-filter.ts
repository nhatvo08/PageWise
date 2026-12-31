import { z } from "zod";

const scopeSchema = z.enum(["global", "project", "session"]);

export function ruleFilter(params: URLSearchParams) {
  const scope = scopeSchema.safeParse(params.get("scope"));
  const projectId = params.get("projectId");
  const sessionId = params.get("sessionId");
  return {
    ...(scope.success ? { scope: scope.data } : {}),
    ...(projectId ? { projectId } : {}),
    ...(sessionId ? { sessionId } : {}),
  };
}
