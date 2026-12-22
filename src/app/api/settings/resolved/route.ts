import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { resolveAllSettings } from "@/features/settings/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const courseId = url.searchParams.get("courseId")?.trim() || undefined;
  const documentId = url.searchParams.get("documentId")?.trim() || undefined;
  const resolved = resolveAllSettings({ courseId, documentId });
  return NextResponse.json({
    context: { courseId: courseId ?? null, documentId: documentId ?? null },
    resolved,
  });
});
