import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import fs from "fs";
import { getDb, schema } from "@/db";

const MIME_BY_TYPE: Record<string, string> = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  if (!doc || !doc.filePath || !fs.existsSync(doc.filePath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(doc.filePath);
  const contentType = MIME_BY_TYPE[doc.fileType] || "application/octet-stream";

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
