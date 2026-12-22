import { NextResponse } from "next/server";
import { runSpeechStep, speechRequestSchema } from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const maxDuration = 180;

export const POST = withApiHandler(async (req: Request) => {
  const step = speechRequestSchema.parse(await req.json());
  const locale = /^vi\b/i.test(req.headers.get("accept-language") || "") ? "vi" : "en";
  return NextResponse.json(await runSpeechStep(step, locale, req.signal));
});
