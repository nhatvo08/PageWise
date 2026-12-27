import { NextResponse } from "next/server";
import { z } from "zod";
import { summarizeWebDiscussion } from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

const bodySchema = z.object({
  force: z.boolean().optional().default(false),
});

export const POST = withApiHandler(async (
  req: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params;
  const raw = await req.json().catch(() => ({}));
  const { force } = bodySchema.parse(raw);
  const locale = /^vi\b/i.test(req.headers.get("accept-language") || "") ? "vi" : "en";
  const result = await summarizeWebDiscussion(id, locale, force);
  return NextResponse.json(result, { status: 200 });
});
