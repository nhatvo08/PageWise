import { NextResponse } from "next/server";
import { currentAccount, revokeInvite } from "@/features/auth/server";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (account.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { id } = await context.params;
    const ok = await revokeInvite(id);
    if (!ok) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
