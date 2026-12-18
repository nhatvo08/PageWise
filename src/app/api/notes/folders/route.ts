import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createFolderSchema,
  createNoteFolder,
  listNoteFolders,
} from "@/features/notes/server";

export const GET = withApiHandler(async () => {
  const folders = listNoteFolders();
  return NextResponse.json({ folders });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createFolderSchema.parse(body);
  const folder = createNoteFolder(parsed);
  return NextResponse.json({ folder }, { status: 201 });
});
