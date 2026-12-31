import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { runVaultBulkAction } from "@/features/notes/server";

const bulkActionSchema = z.object({
  action: z.enum(["delete", "permanent_delete", "move"]),
  noteIds: z.array(z.string().min(1)).max(500).optional(),
  folderIds: z.array(z.string().min(1)).max(200).optional(),
  canvasIds: z.array(z.string().min(1)).max(200).optional(),
  targetFolderId: z.string().min(1).nullable().optional(),
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = bulkActionSchema.parse(body);
  const res = runVaultBulkAction(parsed);
  return NextResponse.json({ ok: true, ...res });
});
