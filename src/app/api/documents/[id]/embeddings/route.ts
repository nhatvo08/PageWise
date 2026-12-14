import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  getDocumentEmbeddingStats,
  reindexDocumentEmbeddings,
} from "@/lib/ai/retrieval";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();
  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const stats = getDocumentEmbeddingStats(id);
  return NextResponse.json(stats);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    const doc = db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(eq(schema.documents.id, id))
      .get();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const missingOnly = Boolean(body?.missingOnly);
    const result = await reindexDocumentEmbeddings(id, { missingOnly });
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to re-index embeddings";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
