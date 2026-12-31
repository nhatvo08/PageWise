import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteNoteFolder,
  getFolderDeleteImpact,
  updateFolderSchema,
  updateNoteFolder,
} from "@/features/notes/server";

export const GET = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    return NextResponse.json({ impact: getFolderDeleteImpact(id) });
  }
);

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
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const sp = new URL(req.url).searchParams;
    const mode = sp.get("mode") === "cascade" ? "cascade" : "keep_children";
    const permanent = sp.get("permanent") === "true";
    const res = deleteNoteFolder(id, { mode, permanent });
    return NextResponse.json({ ok: true, trashed: !permanent, batchId: res.batchId });
  }
);
