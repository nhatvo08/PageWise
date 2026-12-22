import { z } from "zod";
import { getDb, schema } from "@/db";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { ApiError } from "@/shared/api/route-handler";
import { collection, type Collection } from "./schemas";
import { deleteItem, getPreferences, listItems, saveItem, securityTier } from "./service";
import { deleteSecret, listSecrets, saveSecret } from "./secrets-service";
import { inScope } from "./scope";
import { isLocalStdioMcpAllowed } from "@/lib/security/local-tools";

export async function extensionBody(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new ApiError(415, "Expected JSON");
  const buffer = await readRequestBodyWithLimit(req, 768 * 1024);
  try { return JSON.parse(buffer.toString("utf8")) as unknown; }
  catch { throw new ApiError(400, "Invalid JSON"); }
}
export function studioData(req: Request) {
  const db = getDb();
  const query = new URL(req.url).searchParams;
  const ctx = { projectId: query.get("projectId"), assistantId: query.get("assistantId") };
  const scoped = query.has("scope") || !!ctx.projectId || !!ctx.assistantId;
  const tools = listItems("tools").map(r => r.spec);
  const items = Object.fromEntries(collection.options.map(k => [k, listItems(k)
    .filter(r => !r.builtIn && (!scoped || inScope(r.spec,ctx)))
    .map(r => ({ ...r, tier: securityTier(r.spec, tools) }))]));
  const { chatProjects, chatAssistants, aiProviders } = schema;
  return { ...items, preferences: getPreferences(), cliAvailable: isLocalStdioMcpAllowed(),
    secrets: listSecrets(scoped ? ctx : undefined),
    projects: db.select({ id: chatProjects.id, name: chatProjects.name }).from(chatProjects).all(),
    assistants: db.select({ id: chatAssistants.id, name: chatAssistants.name }).from(chatAssistants).all(),
    providers: db.select({ id: aiProviders.id, name: aiProviders.name, model: aiProviders.model }).from(aiProviders).all() };
}
export const itemPayload = z.object({ spec: z.record(z.string(),z.unknown()), enabled: z.boolean().default(false), id: z.string().optional() });
export function extensionRoutes(key: Collection | "secrets") {
  const write = async (req: Request) => {
    const raw = await extensionBody(req);
    if (key === "secrets") return Response.json(saveSecret(raw));
    const { spec, enabled, id } = itemPayload.parse(raw);
    if (req.method === "PATCH" && !id) throw new ApiError(400, "Missing id");
    return Response.json(saveItem(key, spec, enabled, id));
  };
  return {
    GET: () => Response.json(key === "secrets" ? listSecrets() : listItems(key)),
    POST: write, PATCH: write,
    DELETE: (req: Request) => {
      const id = z.string().min(1).parse(new URL(req.url).searchParams.get("id"));
      if (key === "secrets") deleteSecret(id);
      else deleteItem(key, id);
      return Response.json({ ok: true });
    },
  };
}
