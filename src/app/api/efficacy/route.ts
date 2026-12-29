import { withApiHandler } from "@/shared/api/route-handler";
import { getEfficacyLabOverview } from "@/features/efficacy/server";

export const GET = withApiHandler(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  return Response.json(
    getEfficacyLabOverview({
      documentId: sp.get("documentId") || undefined,
      courseId: sp.get("courseId") || undefined,
    })
  );
});
