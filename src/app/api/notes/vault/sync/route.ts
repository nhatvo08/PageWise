import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  getVaultSyncConfig,
  listVaultSyncConflicts,
  syncVaultWithLocalFolder,
} from "@/features/notes/server";

const syncRequestSchema = z.object({
  directory: z.string().trim().min(1).max(600),
  dryRun: z.boolean().optional().default(false),
  mode: z.enum(["two_way", "push_only", "pull_only"]).optional().default("two_way"),
  includeAttachments: z.boolean().optional().default(false),
  includeCanvases: z.boolean().optional().default(false),
});

export const GET = withApiHandler(async () => {
  const config = getVaultSyncConfig();
  let conflictCount = 0;
  if (config.directory) {
    try {
      conflictCount = listVaultSyncConflicts(config.directory).conflicts.length;
    } catch {
      conflictCount = 0;
    }
  }
  return NextResponse.json({ ...config, conflictCount });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = syncRequestSchema.parse(body);
  const result = syncVaultWithLocalFolder(parsed.directory, {
    dryRun: parsed.dryRun,
    mode: parsed.mode,
    includeAttachments: parsed.includeAttachments,
    includeCanvases: parsed.includeCanvases,
  });
  return NextResponse.json({ result });
});
