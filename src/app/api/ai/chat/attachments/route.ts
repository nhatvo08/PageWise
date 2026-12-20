import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  MAX_ATTACHMENT_BYTES,
  saveChatAttachmentBuffer,
} from "@/features/chat/server";

export const POST = withApiHandler(async (req: Request) => {
  const formData = await req.formData();
  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    throw new ApiError(400, "Missing file in form data");
  }
  if (file.size === 0) {
    throw new ApiError(400, "Attachment file is empty");
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new ApiError(413, "Attachment exceeds 15 MB limit");
  }
  const arrayBuf = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  try {
    const attachment = saveChatAttachmentBuffer({
      buffer,
      originalName: file.name,
      mimeType: file.type,
    });
    return NextResponse.json({ attachment }, { status: 201 });
  } catch (err) {
    throw new ApiError(
      400,
      err instanceof Error ? err.message : "Invalid attachment"
    );
  }
});
