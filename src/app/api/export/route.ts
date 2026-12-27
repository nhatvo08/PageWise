import { NextResponse } from "next/server";
import { buildExportDownload } from "@/features/notes/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const payload = await buildExportDownload(searchParams);
  return new NextResponse(payload.body, {
    status: 200,
    headers: {
      "Content-Type": payload.contentType,
      "Content-Disposition": payload.contentDisposition,
    },
  });
});
