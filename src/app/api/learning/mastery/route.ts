import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    throw new ApiError(400, "documentId required");
  }

  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const report = computeDocumentMastery(documentId);
  return NextResponse.json({ mastery: report });
});
