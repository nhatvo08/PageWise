import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { parseFormDataWithLimit } from "@/lib/security/request-body";
import {
  cleanupOrphanAttachmentsToTrash,
  listNoteAttachments,
  MAX_NOTE_ATTACHMENT_BYTES,
  uploadNoteAttachment,
} from "@/features/notes/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const noteId = searchParams.get("noteId")?.trim() || undefined;
  const includeOrphanStatus = searchParams.get("includeOrphanStatus") === "true";
  return NextResponse.json(
    listNoteAttachments({ noteId, includeOrphanStatus })
  );
});

export const POST = withApiHandler(async (req: Request) => {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = (await req.json()) as { action?: string };
    if (body.action === "cleanup_orphans") {
      return NextResponse.json(cleanupOrphanAttachmentsToTrash());
    }
    throw new ApiError(400, "Unsupported JSON action");
  }

  const formData = await parseFormDataWithLimit(
    req,
    MAX_NOTE_ATTACHMENT_BYTES + 2 * 1024 * 1024
  );
  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    throw new ApiError(400, "Missing file in form data");
  }
  const rawNoteId = formData.get("noteId");
  const noteId =
    typeof rawNoteId === "string" && rawNoteId.trim() ? rawNoteId.trim() : null;

  const buffer = Buffer.from(await file.arrayBuffer());
  const attachment = await uploadNoteAttachment({
    buffer,
    fileName: file.name || "attachment",
    mimeType: file.type || "",
    noteId,
  });

  return NextResponse.json({ attachment }, { status: 201 });
});
