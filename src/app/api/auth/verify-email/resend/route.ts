import { NextRequest, NextResponse } from "next/server";
import {
  allowAttempt,
  accountIncludingPending,
  getAppOrigin,
  sendVerificationEmail,
} from "@/features/auth/server";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const account = await accountIncludingPending();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (account.emailVerified) {
      return NextResponse.json({ ok: true, delivered: false }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!(await allowAttempt("verify-resend:" + account.id, 5))) {
      return NextResponse.json({ error: "limited" }, { status: 429 });
    }
    const locale = req.cookies.get("pw_locale")?.value === "en" ? "en" : "vi";
    const delivery = await sendVerificationEmail({
      userId: account.id,
      email: account.email,
      origin: getAppOrigin(req),
      locale,
    });
    return NextResponse.json(
      { ok: true, delivered: delivery.delivered },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return formatErrorResponse(err);
  }
}
