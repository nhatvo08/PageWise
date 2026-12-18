import { withApiHandler } from "@/shared/api/route-handler";
import fs from "fs";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveSafeDocumentMediaPath } from "@/lib/security/media-path";

export const GET = withApiHandler(async (
  _req: Request,
  context: { params: Promise<{ id: string; path: string[] }> }
) => {
  const { id, path: segments } = await context.params;
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const resolved = resolveSafeDocumentMediaPath(doc.id, segments);
  if (!resolved) {
    return NextResponse.json({ error: "Media not found" }, { status: 404 });
  }

  const buffer = fs.readFileSync(resolved.filePath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": resolved.contentType,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
