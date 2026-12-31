import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  getNoteAttachmentById,
  permanentlyDeleteNoteAttachment,
  softDeleteNoteAttachment,
} from "@/features/notes/server";

export const GET = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const includeText =
      new URL(req.url).searchParams.get("includeText") === "true";
    const attachment = getNoteAttachmentById(id, {
      includeExtractedText: includeText,
    });
    return NextResponse.json({ attachment });
  }
);

export const DELETE = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const permanent = new URL(req.url).searchParams.get("permanent") === "true";
    if (permanent) {
      permanentlyDeleteNoteAttachment(id);
    } else {
      softDeleteNoteAttachment(id);
    }
    return NextResponse.json({ ok: true, trashed: !permanent });
  }
);
