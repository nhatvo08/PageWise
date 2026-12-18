import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  commitCourseFlashcards,
  courseFlashcardsRequestSchema,
  previewCourseFlashcards,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = courseFlashcardsRequestSchema.parse(body);

    if (parsed.action === "preview") {
      const cards = await previewCourseFlashcards(id, parsed);
      return NextResponse.json({ cards });
    }

    const result = commitCourseFlashcards(id, parsed.cards);
    return NextResponse.json(result, { status: 201 });
  }
);
