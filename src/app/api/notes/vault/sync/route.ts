import { NextResponse } from "next/server";
import { z } from "zod";
import { workspaceScope } from "@/db/data-dir";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  getVaultSyncConfig,
  syncVaultWithLocalFolder,
} from "@/features/notes/server";

const syncRequestSchema = z.object({
  directory: z.string().trim().min(1).max(600),
  dryRun: z.boolean().optional().default(false),
});

export const GET = withApiHandler(async () => {
  return NextResponse.json(getVaultSyncConfig());
});

export const POST = withApiHandler(async (req: Request) => {
  if (workspaceScope.getStore()) throw new ApiError(403, "Use vault import or export in a private workspace");
  const body = await req.json();
  const parsed = syncRequestSchema.parse(body);
  const result = syncVaultWithLocalFolder(parsed.directory, {
    dryRun: parsed.dryRun,
  });
  return NextResponse.json({ result });
});
