import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteNoteCanvas,
  getNoteCanvasById,
  updateCanvasSchema,
  updateNoteCanvas,
} from "@/features/notes/server";

export const GET = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const canvas = getNoteCanvasById(id);
    return NextResponse.json({ canvas });
  }
);

export const PATCH = withApiHandler(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateCanvasSchema.parse(body);
    const canvas = updateNoteCanvas(id, parsed);
    return NextResponse.json({ canvas });
  }
);

export const DELETE = withApiHandler(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const permanent = new URL(req.url).searchParams.get("permanent") === "true";
    deleteNoteCanvas(id, { permanent });
    return NextResponse.json({ ok: true, trashed: !permanent });
  }
);
