import { NextResponse } from "next/server";
import {
  createManualConcept,
  getMasteryOverview,
  masteryTierSchema,
} from "@/features/concepts/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId") || undefined;
  const courseId = searchParams.get("courseId") || undefined;
  const rawTier = searchParams.get("tier") || undefined;
  const tierParsed = rawTier ? masteryTierSchema.safeParse(rawTier) : null;

  const overview = getMasteryOverview({
    documentId,
    courseId,
    tier: tierParsed?.success ? tierParsed.data : undefined,
  });
  return NextResponse.json(overview);
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const concept = createManualConcept(body);
  return NextResponse.json({ concept }, { status: 201 });
});
