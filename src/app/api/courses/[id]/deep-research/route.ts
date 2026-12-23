import { withApiHandler } from "@/shared/api/route-handler";
import { researchSchema, researchStream } from "@/features/courses/server";
export const POST = withApiHandler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return researchStream(id, researchSchema.parse(await req.json()), req.signal);
});
