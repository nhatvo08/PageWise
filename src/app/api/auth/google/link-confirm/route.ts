import { NextRequest, NextResponse } from "next/server";
import {
  confirmPendingGoogleLink,
  cookieName,
  getClientIp,
  googleLinkCookie,
  linkGoogleConfirmSchema,
  sessionCookieOptions,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = linkGoogleConfirmSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await confirmPendingGoogleLink({
      pendingCookieRaw: req.cookies.get(googleLinkCookie)?.value,
      password: input.password,
      meta: {
        userAgent: req.headers.get("user-agent"),
        ip: getClientIp(req),
      },
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const response = NextResponse.json(
      { ok: true, next: result.next },
      { headers: { "Cache-Control": "no-store" } }
    );
    response.cookies.set(googleLinkCookie, "", sessionCookieOptions(req, 0));
    response.cookies.set(cookieName, result.token, sessionCookieOptions(req, result.maxAge));
    return response;
  } catch (err) {
    return formatErrorResponse(err);
  }
}
