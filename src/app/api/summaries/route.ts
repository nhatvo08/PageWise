import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  generateSummary,
  generateSummarySchema,
  listSummaries,
  repairMermaidSchema,
  repairSummaryMermaid,
} from "@/features/mindmap/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    throw new ApiError(400, "documentId required");
  }
  const summaries = listSummaries(documentId);
  return NextResponse.json({ summaries });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();

  if (body?.action === "repair_mermaid") {
    const parsed = repairMermaidSchema.parse(body);
    const summary = await repairSummaryMermaid(parsed);
    return NextResponse.json({ summary });
  }

  const parsed = generateSummarySchema.parse(body);
  const { status, summary } = await generateSummary(parsed);
  return NextResponse.json({ summary }, { status });
});
