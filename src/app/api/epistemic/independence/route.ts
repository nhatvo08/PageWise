import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  recordCognitiveIndependenceEvent,
  recordIndependenceEventSchema,
} from "@/features/epistemic/server";

const MAX_INDEP_JSON_BYTES = 32 * 1024;

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_INDEP_JSON_BYTES);
  const input = recordIndependenceEventSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  return Response.json(recordCognitiveIndependenceEvent(input), { status: 201 });
});
