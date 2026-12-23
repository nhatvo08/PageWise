import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { extractDocument } from "@/lib/adapters/multimodal-enrich";
export const POST = withApiHandler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const { text } = z.object({ text: z.string().trim().min(1).max(500000).optional() }).parse(await req.json());
  return Response.json(await extractDocument(id, text));
});
