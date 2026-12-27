import { NextResponse } from "next/server";
import {
  listLibraryDocumentsWithStats,
  uploadLibraryDocumentFromRequest,
} from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async () => {
  return NextResponse.json(listLibraryDocumentsWithStats());
});

export const POST = withApiHandler(async (req: Request) => {
  const result = await uploadLibraryDocumentFromRequest(req);
  return NextResponse.json(result, { status: 201 });
});
