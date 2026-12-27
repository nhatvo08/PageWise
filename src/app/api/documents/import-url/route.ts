import { NextResponse } from "next/server";
import { importLibraryUrl, importUrlSchema } from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const input = importUrlSchema.parse(await req.json());
  const locale = /^vi\b/i.test(req.headers.get("accept-language") || "") ? "vi" : "en";
  const result = await importLibraryUrl(input, locale, req.signal);
  const status = "duplicate" in result && result.duplicate
    ? 200
    : "updated" in result && result.updated
      ? 200
      : 201;
  return NextResponse.json(result, { status });
});
