import { withApiHandler } from "@/shared/api/route-handler";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import fs from "fs";
import { getDb, resolveUploadFilePath, schema } from "@/db";
import { buildAttachmentContentDisposition } from "@/lib/content-disposition";

const MIME_BY_TYPE: Record<string, string> = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
};

export const GET = withApiHandler(async (
  _req: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params;
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  const resolvedPath = doc ? resolveUploadFilePath(doc.filePath) : null;
  if (!doc || !resolvedPath) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(resolvedPath);
  const contentType = MIME_BY_TYPE[doc.fileType] || "application/octet-stream";
  const rawFileName = doc.fileName || `${doc.id}.${doc.fileType}`;

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(buffer.length),
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };

  // Prevent stored XSS if a user navigates directly to uploaded/imported HTML or non-PDF files
  if (doc.fileType !== "pdf") {
    headers["Content-Disposition"] = buildAttachmentContentDisposition(rawFileName);
    headers["Content-Security-Policy"] = "sandbox";
  }

  return new NextResponse(buffer, {
    status: 200,
    headers,
  });
});
