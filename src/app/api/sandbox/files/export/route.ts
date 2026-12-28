import { withApiHandler } from "@/shared/api/route-handler";
import { buildAttachmentContentDisposition } from "@/lib/content-disposition";
import {
  exportSandboxZipBuffer,
  sandboxScopeQuerySchema,
} from "@/features/sandbox/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const parsed = sandboxScopeQuerySchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
    projectId: url.searchParams.get("projectId") || undefined,
  });

  const zipBuffer = await exportSandboxZipBuffer(parsed);
  const safeName = `pagewise-sandbox-${parsed.sessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)}.zip`;
  return new Response(new Uint8Array(zipBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": buildAttachmentContentDisposition(safeName),
      "Cache-Control": "no-store",
    },
  });
});
