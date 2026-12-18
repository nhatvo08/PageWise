import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  ocrPdfPageWithVision,
  pdfPageOcrRequestSchema,
} from "@/features/vision/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = pdfPageOcrRequestSchema.parse(body);
    const result = await ocrPdfPageWithVision(id, parsed, req.signal);
    return NextResponse.json(result);
  }
);
