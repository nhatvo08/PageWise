import { withApiHandler } from "@/shared/api/route-handler";
import { askHostSchema, askHosts } from "@/features/courses/server";
export const POST = withApiHandler(async (req: Request, ctx: { params: Promise<{ id: string; itemId: string }> }) => {
  const { id, itemId } = await ctx.params;
  return Response.json(await askHosts(id, itemId, askHostSchema.parse(await req.json())));
});
