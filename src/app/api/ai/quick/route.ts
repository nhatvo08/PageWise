import { quickAiRequestSchema, runQuickAiRequest } from "@/features/chat/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const parsed = quickAiRequestSchema.parse(await req.json());
  return runQuickAiRequest(parsed, req.signal);
});
