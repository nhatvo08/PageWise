import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { importVaultFromZip } from "@/features/notes/server";
import { parseFormDataWithLimit } from "@/lib/security/request-body";

export const POST = withApiHandler(async (req: Request) => {
  const form = await parseFormDataWithLimit(
    req,
    50 * 1024 * 1024 + 2 * 1024 * 1024
  );

  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new ApiError(400, "Missing .zip vault file");
  }
  if (file.size === 0) {
    throw new ApiError(400, "Empty .zip vault file");
  }
  if (file.size > 50 * 1024 * 1024) {
    throw new ApiError(400, "Vault archive exceeds 50 MB limit");
  }

  const rawMode = String(form.get("conflictMode") || "skip");
  const conflictMode =
    rawMode === "overwrite" || rawMode === "duplicate" ? rawMode : "skip";

  const arrayBuffer = await file.arrayBuffer();
  const summary = await importVaultFromZip(Buffer.from(arrayBuffer), {
    conflictMode,
  });

  return NextResponse.json({ summary });
});
