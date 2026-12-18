import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteNoteFolder,
  updateFolderSchema,
  updateNoteFolder,
} from "@/features/notes/server";

export const PATCH = withApiHandler(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateFolderSchema.parse(body);
    const folder = updateNoteFolder(id, parsed);
    return NextResponse.json({ folder });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    deleteNoteFolder(id);
    return NextResponse.json({ ok: true });
  }
);
