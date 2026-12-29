import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  deleteKnowledgeClaim,
  reviseClaimSchema,
  reviseKnowledgeClaim,
} from "@/features/memory/server";

const MAX_MEMORY_JSON_BYTES = 128 * 1024;

export const PATCH = withApiHandler(
  async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
    const { id } = await ctx.params;
    const buf = await readRequestBodyWithLimit(req, MAX_MEMORY_JSON_BYTES);
    const input = reviseClaimSchema.parse(JSON.parse(buf.toString("utf8")) as unknown);
    return Response.json(reviseKnowledgeClaim(id, input));
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
    const { id } = await ctx.params;
    deleteKnowledgeClaim(id);
    return Response.json({ ok: true });
  }
);
