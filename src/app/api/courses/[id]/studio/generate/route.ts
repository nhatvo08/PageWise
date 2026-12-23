import {studioGeneratorRegistry} from "@/core";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  ensureStudioPluginsRegistered,
  generateStudioArtifactSchema,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = generateStudioArtifactSchema.parse(body);
    ensureStudioPluginsRegistered();
    const plugin=studioGeneratorRegistry.get("course."+parsed.kind)??studioGeneratorRegistry.require("course.artifact");
    const item=await plugin.generate({courseId:id,payload:parsed});
    return NextResponse.json({ item }, { status: 201 });
  }
);
