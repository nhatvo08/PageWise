import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  courseSourceGuideRequestSchema,
  generateSourceGuide,
  getSourcePassagePreview,
} from "@/features/courses/server";

export const GET = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; docId: string }> }
  ) => {
    const { id, docId } = await context.params;
    const url = new URL(req.url);
    const unitParam = Number(url.searchParams.get("unit") || "1");
    const query = url.searchParams.get("q") || undefined;
    const preview = getSourcePassagePreview({
      courseId: id,
      documentId: docId,
      unitIndex: Number.isFinite(unitParam) ? unitParam : 1,
      query,
    });
    return NextResponse.json({ preview });
  }
);

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string; docId: string }> }
  ) => {
    const { id, docId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = courseSourceGuideRequestSchema.parse(body);
    const guide = await generateSourceGuide(id, docId, parsed);
    return NextResponse.json({ guide });
  }
);
