import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { queryCompiledShapeCatalog } from "@/features/notes/server";

export const GET = withApiHandler(async (req: NextRequest) => {
  const q = req.nextUrl.searchParams.get("q") ?? undefined;
  const group = req.nextUrl.searchParams.get("group") ?? undefined;
  const result = queryCompiledShapeCatalog({ q, group });
  return NextResponse.json(result, {
    headers: {
      "Cache-Control": "public, max-age=300",
    },
  });
});
