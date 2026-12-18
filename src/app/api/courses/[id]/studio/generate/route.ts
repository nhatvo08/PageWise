import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  generateStudioArtifact,
  generateStudioArtifactSchema,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = generateStudioArtifactSchema.parse(body);
    const item = await generateStudioArtifact(id, parsed);
    return NextResponse.json({ item }, { status: 201 });
  }
);
