import { withApiHandler } from "@/shared/api/route-handler";
import {
  courseChatRequestSchema,
  streamCourseChatReply,
} from "@/features/courses/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = courseChatRequestSchema.parse(body);
    return await streamCourseChatReply(id, parsed, req.signal);
  }
);
