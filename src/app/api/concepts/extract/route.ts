import { NextResponse } from "next/server";
import { extractUnitConcepts } from "@/features/concepts/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const result = await extractUnitConcepts(body);
  return NextResponse.json(result);
});
