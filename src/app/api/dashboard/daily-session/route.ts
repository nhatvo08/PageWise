import { withApiHandler } from "@/shared/api/route-handler";
import { buildDailyGuidedSession, dailyMinutesSchema } from "@/features/dashboard/server";

export const GET = withApiHandler(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const minutes = dailyMinutesSchema.parse(Number(params.get("minutes") ?? 10));
  return Response.json(buildDailyGuidedSession(minutes, Date.now(), params.get("locale") === "en" ? "en" : "vi"));
});
