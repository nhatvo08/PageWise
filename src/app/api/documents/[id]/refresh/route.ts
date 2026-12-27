import { NextResponse } from "next/server";
import { refreshWebDocument } from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (
  req: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params;
  const locale = /^vi\b/i.test(req.headers.get("accept-language") || "") ? "vi" : "en";
  const result = await refreshWebDocument(id, locale, req.signal);
  return NextResponse.json(result, { status: 200 });
});
