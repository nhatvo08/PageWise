import { withApiHandler } from "@/shared/api/route-handler";
import { readGraph, generateGraph, graphInput } from "@/features/courses/server";
type Context = { params: Promise<{ id: string }> };
export const GET = withApiHandler(async (_: Request, ctx: Context) => Response.json({ graph: readGraph((await ctx.params).id) }));
export const POST = withApiHandler(async (req: Request, ctx: Context) =>
  Response.json({ graph: await generateGraph((await ctx.params).id, graphInput.parse(await req.json())) }),
);
