import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createCanvasSchema,
  createNoteCanvas,
  listNoteCanvases,
} from "@/features/notes/server";

export const GET = withApiHandler(async () => {
  const canvases = listNoteCanvases();
  return NextResponse.json({ canvases });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createCanvasSchema.parse(body);
  const canvas = createNoteCanvas(parsed);
  return NextResponse.json({ canvas }, { status: 201 });
});
