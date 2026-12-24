import { parseFormDataWithLimit } from "@/lib/security/request-body";
import { MAX_REQUEST_BODY_BYTES } from "@/lib/security/body-limits";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  backupStats, createDataBackupZip, inspectBackupZip, restoreDataBackupZip, zipLimit,
} from "@/features/settings/server";

const flag = z.enum(["0", "1"]);

export const GET = withApiHandler(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  if (params.get("stats") === "1") return Response.json(backupStats());
  const includeSecret = flag.parse(params.get("includeSecret") ?? "0") === "1";
  const data = await createDataBackupZip({ includeSecret });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
  return new Response(new Uint8Array(data), { headers: {
    "Content-Type": "application/zip",
    "Content-Disposition": 'attachment; filename="pagewise-backup-' + stamp + '.zip"',
  } });
});

export const POST = withApiHandler(async (req: Request) => {
  const form = await parseFormDataWithLimit(req, MAX_REQUEST_BODY_BYTES);
  const file = form.get("file");
  const dryRun = flag.parse(form.get("dryRun") ?? "1");
  if (!(file instanceof File)) throw new ApiError(400, "Expected ZIP file");
  if (file.size > zipLimit) throw new ApiError(413, "Backup too large");
  const data = Buffer.from(await file.arrayBuffer());
  return Response.json(await (dryRun === "1" ? inspectBackupZip(data) : restoreDataBackupZip(data)));
});
