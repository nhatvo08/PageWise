import { withApiHandler } from "@/shared/api/route-handler";
import { getMemoryOverview } from "@/features/memory/server";

export const GET = withApiHandler(async () => {
  return Response.json(getMemoryOverview());
});
