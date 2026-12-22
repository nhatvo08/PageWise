import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { inspectStoredArtifactFile } from "@/features/artifacts/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const source = searchParams.get("source");
  const fileRef = searchParams.get("ref");
  const displayName = searchParams.get("name") || undefined;
  if (
    (source !== "generated" &&
      source !== "workspace" &&
      source !== "attachment") ||
    !fileRef
  ) {
    throw new ApiError(
      400,
      "Valid source (generated|workspace|attachment) and ref required"
    );
  }
  const artifact = await inspectStoredArtifactFile({
    source,
    fileRef,
    displayName,
  });
  return NextResponse.json({ artifact });
});
