import { z } from "zod";

const sessionSchema = z.object({ sessionId: z.string().trim().min(1).max(120) });

export function parseSandboxSession(req: Request): string {
  return sessionSchema.parse({ sessionId: new URL(req.url).searchParams.get("sessionId") ?? "" }).sessionId;
}
