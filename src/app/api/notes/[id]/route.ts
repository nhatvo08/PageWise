import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteNote,
  getNoteById,
  updateNote,
  updateNoteSchema,
} from "@/features/notes/server";

export const GET = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const note = getNoteById(id);
    return NextResponse.json({ note });
  }
);

export const PATCH = withApiHandler(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateNoteSchema.parse(body);
    const note = updateNote(id, parsed);
    return NextResponse.json({ note });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    deleteNote(id);
    return NextResponse.json({ ok: true });
  }
);
