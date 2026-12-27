import { NextResponse } from "next/server";
import { bulkDocumentActionSchema, runBulkDocumentAction } from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const input = bulkDocumentActionSchema.parse(await req.json());
  const result = runBulkDocumentAction(input);
  return NextResponse.json(result, { status: 200 });
});
