import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  artifactExportRequestSchema,
  buildExportedArtifactBinary,
} from "@/features/artifacts/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = artifactExportRequestSchema.parse(body);
  const { buffer, mediaType, fileName } =
    await buildExportedArtifactBinary(parsed);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": mediaType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
});
