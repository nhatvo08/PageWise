import { NextResponse } from "next/server";
import { z } from "zod";
import { hybridRetrieve, searchDocumentExact } from "@/lib/ai/retrieval";
import { withApiHandler } from "@/shared/api/route-handler";

const searchSchema = z.object({
  documentId: z.string().min(1),
  query: z.string().trim().min(1).max(500),
  limit: z.number().int().min(1).max(20).optional().default(6),
  mode: z.enum(["smart", "exact"]).optional().default("smart"),
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = searchSchema.parse(body);

  if (parsed.mode === "exact") {
    const exact = searchDocumentExact(parsed.documentId, parsed.query);
    return NextResponse.json(exact);
  }

  const results = await hybridRetrieve(
    parsed.documentId,
    parsed.query,
    parsed.limit,
    { allowFallback: false }
  );
  return NextResponse.json({ results });
});
