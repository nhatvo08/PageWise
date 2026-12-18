import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  setCourseDocuments,
  setCourseDocumentsSchema,
} from "@/features/courses/server";

export const PUT = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = setCourseDocumentsSchema.parse(body);
    const course = setCourseDocuments(id, parsed);
    return NextResponse.json({ course });
  }
);
