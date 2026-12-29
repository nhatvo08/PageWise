import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  getEpistemicOverview,
  runEpistemicAnalysis,
  runEpistemicAnalysisSchema,
} from "@/features/epistemic/server";

const MAX_EPISTEMIC_JSON_BYTES = 128 * 1024;

export const GET = withApiHandler(async () => {
  return Response.json(getEpistemicOverview());
});

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_EPISTEMIC_JSON_BYTES);
  const input = runEpistemicAnalysisSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  return Response.json(await runEpistemicAnalysis(input), { status: 201 });
});
