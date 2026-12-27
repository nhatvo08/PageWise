import { NextResponse } from "next/server";
import {
  generateTransferProbe,
  gradeTransferProbe,
  transferRequestSchema,
} from "@/features/concepts/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = transferRequestSchema.parse(body);

    if (parsed.action === "generate") {
      const result = await generateTransferProbe({
        conceptId: id,
        locale: parsed.locale,
      });
      return NextResponse.json(result);
    }

    const graded = await gradeTransferProbe({
      conceptId: id,
      scenario: parsed.scenario,
      taskPrompt: parsed.taskPrompt,
      rubric: parsed.rubric,
      learnerAnswer: parsed.learnerAnswer,
      confidenceLevel: parsed.confidenceLevel ?? null,
      selfScore: parsed.selfScore ?? null,
      locale: parsed.locale,
    });
    return NextResponse.json(graded);
  }
);
