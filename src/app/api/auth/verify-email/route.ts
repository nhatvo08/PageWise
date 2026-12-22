import { NextRequest, NextResponse } from "next/server";
import { accountIncludingPending, verificationRequired, verifyEmailToken, verifyTokenSchema } from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = verifyTokenSchema.parse(JSON.parse(raw.toString("utf8")));
    const account = await accountIncludingPending();
    if (verificationRequired() && !account) {
      return NextResponse.json({ error: "login_required" }, { status: 401 });
    }
    const result = await verifyEmailToken(input.token, account?.id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
