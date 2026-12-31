import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  listVaultSyncConflicts,
  resolveVaultSyncConflict,
} from "@/features/notes/server";

const resolveConflictSchema = z.object({
  directory: z.string().trim().max(600).optional(),
  conflictFile: z.string().trim().min(1).max(500),
  resolution: z.enum(["keep_db", "keep_disk", "keep_both"]),
});

export const GET = withApiHandler(async (req: Request) => {
  const dir = new URL(req.url).searchParams.get("directory") || undefined;
  return NextResponse.json(listVaultSyncConflicts(dir));
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = resolveConflictSchema.parse(body);
  return NextResponse.json(resolveVaultSyncConflict(parsed));
});
