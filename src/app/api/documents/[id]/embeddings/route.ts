import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  getDocumentEmbeddingStats,
  reindexDocumentEmbeddings,
} from "@/lib/ai/retrieval";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

function assertDocumentExists(id: string) {
  const doc = getDb()
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");
}

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    assertDocumentExists(id);
    return NextResponse.json(getDocumentEmbeddingStats(id));
  }
);

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    assertDocumentExists(id);
    const body = await req.json().catch(() => ({}));
    const missingOnly = Boolean(body?.missingOnly);
    try {
      const result = await reindexDocumentEmbeddings(id, { missingOnly });
      return NextResponse.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to re-index embeddings";
      throw new ApiError(400, message);
    }
  }
);
