import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  deepenDeterministicSummaryWithAi,
  deterministicSummarySchema,
  generateDeterministicSummary,
  generateSummary,
  generateSummarySchema,
  listSummaries,
  repairMermaidSchema,
  repairSummaryMermaid,
  updateSummaryManually,
  updateSummaryManualSchema,
  upgradeSummarySchema,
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

  if (body?.action === "update_manual") {
    const parsed = updateSummaryManualSchema.parse(body);
    const summary = updateSummaryManually(parsed);
    return NextResponse.json({ summary });
  }

  if (body?.mode === "deterministic") {
    const parsed = deterministicSummarySchema.parse(body);
    const { status, summary } = generateDeterministicSummary(parsed);
    return NextResponse.json({ summary }, { status });
  }

  if (body?.mode === "upgrade") {
    const parsed = upgradeSummarySchema.parse(body);
    const summary = await deepenDeterministicSummaryWithAi(parsed);
    return NextResponse.json({ summary });
  }

  const parsed = generateSummarySchema.parse(body);
  const { status, summary } = await generateSummary(parsed);
  return NextResponse.json({ summary }, { status });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = updateSummaryManualSchema.parse(body);
  const summary = updateSummaryManually(parsed);
  return NextResponse.json({ summary });
});
