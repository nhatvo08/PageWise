import { NextResponse } from "next/server";
import { z } from "zod";
import {
  hybridRetrieve,
  searchDocumentExact,
  unifiedOfflineSearch,
} from "@/lib/ai/retrieval";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

const searchSchema = z.object({
  documentId: z.string().min(1).optional(),
  courseId: z.string().min(1).optional(),
  query: z.string().trim().max(500).optional().default(""),
  limit: z.number().int().min(1).max(50).optional().default(12),
  mode: z.enum(["smart", "exact", "unified"]).optional().default("smart"),
  entityTypes: z
    .array(z.enum(["chunk", "highlight", "note", "flashcard", "concept"]))
    .optional(),
  highlightRole: z
    .enum(["key_point", "definition", "example", "confusion", "exam_focus"])
    .optional(),
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = searchSchema.parse(body);

  if (parsed.mode === "unified") {
    const unified = unifiedOfflineSearch({
      query: parsed.query,
      documentId: parsed.documentId,
      courseId: parsed.courseId,
      entityTypes: parsed.entityTypes,
      highlightRole: parsed.highlightRole,
      limit: parsed.limit,
    });
    return NextResponse.json(unified);
  }

  if (!parsed.documentId || !parsed.query) {
    throw new ApiError(400, "documentId and query are required");
  }

  if (parsed.mode === "exact") {
    const exact = searchDocumentExact(parsed.documentId, parsed.query);
    return NextResponse.json(exact);
  }

  const results = await hybridRetrieve(
    parsed.documentId,
    parsed.query,
    Math.min(20, parsed.limit),
    { allowFallback: false }
  );
  return NextResponse.json({ results });
});
