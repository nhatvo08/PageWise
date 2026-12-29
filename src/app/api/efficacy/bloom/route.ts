import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  bloomActionSchema,
  generateHigherOrderTask,
  submitHigherOrderWork,
} from "@/features/efficacy/server";

const MAX_BLOOM_JSON_BYTES = 128 * 1024;

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_BLOOM_JSON_BYTES);
  const input = bloomActionSchema.parse(JSON.parse(buf.toString("utf8")) as unknown);
  if (input.action === "generate") {
    return Response.json(generateHigherOrderTask(input));
  }
  return Response.json(submitHigherOrderWork(input), { status: 201 });
});
