import { withApiHandler } from "@/shared/api/route-handler";
import { discoveryInput, runDiscovery } from "@/features/courses/server";
export const POST = withApiHandler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return Response.json(await runDiscovery(id, discoveryInput.parse(await req.json()), req.signal));
});
