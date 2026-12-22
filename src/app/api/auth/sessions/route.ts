import { NextRequest, NextResponse } from "next/server";
import {
  cookieName,
  currentAccount,
  listUserSessions,
  revokeOtherUserSessions,
} from "@/features/auth/server";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function GET(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const sessions = await listUserSessions(account.id, req.cookies.get(cookieName)?.value);
    return NextResponse.json({ sessions }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const revoked = await revokeOtherUserSessions(
      account.id,
      req.cookies.get(cookieName)?.value
    );
    return NextResponse.json({ ok: true, revoked }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
