import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { exportVaultToZip } from "@/features/notes/server";
import { getTodayKey } from "@/lib/utils";

export const GET = withApiHandler(async () => {
  const buffer = await exportVaultToZip();
  const today = getTodayKey();
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="pagewise-vault-${today}.zip"`,
    },
  });
});
