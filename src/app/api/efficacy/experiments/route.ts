import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  createExperimentSchema,
  createLearningExperiment,
  patchExperimentSchema,
  updateExperimentStatus,
} from "@/features/efficacy/server";

const MAX_EXP_JSON_BYTES = 64 * 1024;

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_EXP_JSON_BYTES);
  const input = createExperimentSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  return Response.json(createLearningExperiment(input), { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_EXP_JSON_BYTES);
  const input = patchExperimentSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  return Response.json(updateExperimentStatus(input.id, input.status));
});
