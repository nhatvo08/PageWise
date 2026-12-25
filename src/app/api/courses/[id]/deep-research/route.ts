import { withApiHandler } from "@/shared/api/route-handler";
import { researchSchema, researchStream, streamCourseChatReply } from "@/features/courses/server";

export const POST = withApiHandler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const parsed = researchSchema.parse(await req.json());
  if (parsed.streamFormat === "events") {
    return await streamCourseChatReply(id, { ...parsed, deepResearch: true }, req.signal);
  }
  return researchStream(id, parsed, req.signal);
});
