import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  benchmarkLearnerEngines,
  evaluateLongitudinalLearnerModel,
  exportAnonymizedEventStream,
  syncLongitudinalCanonicalConcepts,
} from "@/features/concepts/server";

const MAX_DIAGNOSTICS_JSON_BYTES = 64 * 1024;

const diagnosticsActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync_canonical") }),
  z.object({
    action: z.literal("benchmark"),
    seed: z.number().int().min(1).max(100_000).optional().default(42),
    engineIds: z.array(z.string().min(1)).optional(),
  }),
  z.object({
    action: z.literal("export_anonymized"),
    salt: z.string().trim().min(4).max(120).optional(),
  }),
]);

export const GET = withApiHandler(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  return Response.json(
    evaluateLongitudinalLearnerModel({
      engineId: sp.get("engineId") || undefined,
      documentId: sp.get("documentId") || undefined,
      courseId: sp.get("courseId") || undefined,
    })
  );
});

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_DIAGNOSTICS_JSON_BYTES);
  const input = diagnosticsActionSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );

  if (input.action === "sync_canonical") {
    return Response.json(syncLongitudinalCanonicalConcepts());
  }
  if (input.action === "benchmark") {
    return Response.json(benchmarkLearnerEngines(input.engineIds, input.seed));
  }
  return Response.json(exportAnonymizedEventStream(input.salt));
});
