import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { findRelatedConceptsAcrossDocs } from "@/features/courses/server";

export const GET = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const query = (searchParams.get("q") || "").trim();
    const limit = Math.max(
      1,
      Math.min(12, Number(searchParams.get("limit") || 6) || 6)
    );
    const related = await findRelatedConceptsAcrossDocs({
      documentId: id,
      query,
      limit,
    });
    return NextResponse.json({ related });
  }
);
