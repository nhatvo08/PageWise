import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { customToolSpec, executeTool, extensionBody, resolveExtensions, testDraft } from "@/features/chat-extensions/server";

const payload = z.object({ draft: customToolSpec, sampleArgs: z.record(z.string(),z.unknown()), live: z.boolean().default(false) });
export const POST = withApiHandler(async (req: Request) => {
  const { draft, sampleArgs, live } = payload.parse(await extensionBody(req));
  const { tools } = resolveExtensions({ ...draft, surface: "standalone" });
  if (!live || draft.kind !== "http") return Response.json(await testDraft(draft, sampleArgs, { tools }));
  const start = Date.now();
  try {
    const output = await executeTool(draft, sampleArgs, draft);
    return Response.json({ ok: true, output, logs: [], validationErrors: [], durationMs: Date.now() - start });
  } catch {
    return Response.json({ ok: false, output: null, logs: [], validationErrors: ["HTTP request failed"], durationMs: Date.now() - start });
  }
});
