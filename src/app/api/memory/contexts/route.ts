import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  listAcquisitionContexts,
  upsertAcquisitionContext,
  upsertAcquisitionContextSchema,
} from "@/features/memory/server";

const MAX_MEMORY_JSON_BYTES = 64 * 1024;

export const GET = withApiHandler(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  return Response.json({
    contexts: listAcquisitionContexts({
      entityType: sp.get("entityType") || undefined,
      entityId: sp.get("entityId") || undefined,
    }),
  });
});

export const PUT = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_MEMORY_JSON_BYTES);
  const input = upsertAcquisitionContextSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  return Response.json(upsertAcquisitionContext(input));
});
