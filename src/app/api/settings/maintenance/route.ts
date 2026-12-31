import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getSystemMaintenanceSnapshot,
  runSystemMaintenanceAction,
} from "@/features/settings/server";
import { withApiHandler } from "@/shared/api/route-handler";

const maintenanceActionSchema = z.object({
  action: z.enum([
    "wal_checkpoint",
    "vacuum",
    "rebuild_fts",
    "purge_orphan_overrides",
    "clean_orphans",
  ]),
  dryRun: z.boolean().optional(),
  paths: z.array(z.string().min(1).max(300)).max(200).optional(),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const scanOrphans = url.searchParams.get("scanOrphans") === "1";
  return NextResponse.json(getSystemMaintenanceSnapshot({ scanOrphans }));
});

export const POST = withApiHandler(async (req: Request) => {
  const body = maintenanceActionSchema.parse(await req.json());
  const result = runSystemMaintenanceAction(body);
  return NextResponse.json(result);
});
