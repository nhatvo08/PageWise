import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { narrateSlide } from "@/features/courses/server";
export const POST = withApiHandler(async (req: Request, ctx: { params: Promise<{ id: string; itemId: string }> }) => {
  const { id, itemId } = await ctx.params;
  const { index } = z.object({ index: z.number().int().nonnegative() }).parse(await req.json());
  const result = await narrateSlide(id, itemId, index);
  return result
    ? new Response(new Uint8Array(result.buffer), { headers: { "Content-Type": result.mimeType } })
    : new Response(null, { status: 204 });
});
