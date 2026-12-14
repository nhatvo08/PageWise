import { withApiHandler } from "@/shared/api/route-handler";
import { chatRequestSchema, streamChatReply } from "@/features/chat/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = chatRequestSchema.parse(body);
  return streamChatReply(parsed, req.signal);
});
