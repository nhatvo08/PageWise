import { NextResponse } from "next/server";
import { z } from "zod";
import { hybridRetrieve } from "@/lib/ai/retrieval";

const searchSchema = z.object({
  documentId: z.string().min(1),
  query: z.string().min(1).max(500),
  limit: z.number().int().min(1).max(20).optional().default(6),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = searchSchema.parse(body);
    const results = await hybridRetrieve(
      parsed.documentId,
      parsed.query,
      parsed.limit
    );
    return NextResponse.json({ results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
