import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  bundleActionSchema,
  exportOpenKnowledgeBundle,
  getSovereigntyOverview,
  importOpenKnowledgeBundle,
  verifyOpenKnowledgeBundle,
} from "@/features/sovereignty/server";
import { ensureMemoryExporterRegistered } from "@/features/memory/server";
import { ensureLearnerResearchExporterRegistered } from "@/features/concepts/server";
import { ensureEpistemicExporterRegistered } from "@/features/epistemic/server";
import { ensureEfficacyExporterRegistered } from "@/features/efficacy/server";

const MAX_SOVEREIGNTY_JSON_BYTES = 256 * 1024;

export const GET = withApiHandler(async () => {
  return Response.json(getSovereigntyOverview());
});

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_SOVEREIGNTY_JSON_BYTES);
  const body = JSON.parse(buf.toString("utf8")) as unknown;
  const input = bundleActionSchema.parse(body);

  if (input.action === "export") {
    ensureMemoryExporterRegistered();
    ensureLearnerResearchExporterRegistered();
    ensureEpistemicExporterRegistered();
    ensureEfficacyExporterRegistered();
    return Response.json(
      exportOpenKnowledgeBundle({
        targetDir: input.targetDir,
        includeRawFiles: input.includeRawFiles,
      })
    );
  }

  if (input.action === "verify") {
    return Response.json(verifyOpenKnowledgeBundle(input.targetDir));
  }

  return Response.json(
    importOpenKnowledgeBundle({
      targetDir: input.targetDir,
      dryRun: input.dryRun,
      includeRawFiles: input.includeRawFiles,
    })
  );
});
