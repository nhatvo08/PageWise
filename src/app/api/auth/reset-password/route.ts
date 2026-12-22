import { NextRequest, NextResponse } from "next/server";
import {
  cookieName,
  resetPasswordSchema,
  resetPasswordWithToken,
  sessionCookieOptions,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = resetPasswordSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await resetPasswordWithToken(input.token, input.newPassword);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(cookieName, "", sessionCookieOptions(req, 0));
    return response;
  } catch (err) {
    return formatErrorResponse(err);
  }
}
