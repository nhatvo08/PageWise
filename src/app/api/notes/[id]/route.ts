import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  deleteNote,
  getNoteById,
  updateNoteSchema,
  updateNoteWithDetails,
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
    const { note, updatedLinkedNotes } = updateNoteWithDetails(id, parsed);
    return NextResponse.json({ note, updatedLinkedNotes });
  }
);

export const DELETE = withApiHandler(
  async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
    const { id } = await params;
    const permanent = new URL(req.url).searchParams.get("permanent") === "true";
    deleteNote(id, { permanent });
    return NextResponse.json({ ok: true, trashed: !permanent });
  }
);
