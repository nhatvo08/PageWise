import { NextResponse } from "next/server";
import { currentAccount, unlinkGoogleAccount } from "@/features/auth/server";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function DELETE() {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const result = await unlinkGoogleAccount(account.id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
