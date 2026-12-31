import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  browseLocalDirectories,
  createLocalSyncSubfolder,
} from "@/features/notes/server";

const createDirSchema = z.object({
  parentPath: z.string().trim().min(1).max(600),
  folderName: z.string().trim().min(1).max(120),
});

export const GET = withApiHandler(async (req: Request) => {
  const rawPath = new URL(req.url).searchParams.get("path") || undefined;
  return NextResponse.json(browseLocalDirectories(rawPath));
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createDirSchema.parse(body);
  return NextResponse.json(
    createLocalSyncSubfolder(parsed.parentPath, parsed.folderName),
    { status: 201 }
  );
});
