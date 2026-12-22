import { NextRequest, NextResponse } from "next/server";
import {
  authenticate,
  cookieName,
  credentialsSchema,
  getAppOrigin,
  getClientIp,
  isEmailDeliveryConfigured,
  lifetime,
  revoke,
  sendVerificationEmail,
  sessionCookieOptions,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

function sessionResponse(req: Request, token: string, maxAge = lifetime) {
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(cookieName, token, sessionCookieOptions(req, token ? maxAge : 0));
  return response;
}

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return NextResponse.json({ error: "Expected JSON" }, { status: 415 });
    }
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = credentialsSchema.parse(JSON.parse(raw.toString("utf8")));
    const source = getClientIp(req);
    const result = await authenticate(input, source, {
      userAgent: req.headers.get("user-agent"),
      ip: source,
      rememberMe: input.rememberMe,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    if (input.action === "register" && isEmailDeliveryConfigured()) {
      const origin = getAppOrigin(req);
      const locale = req.cookies.get("pw_locale")?.value === "en" ? "en" : "vi";
      await sendVerificationEmail({
        userId: result.user.id,
        email: result.user.email,
        origin,
        locale,
      }).catch(() => console.error("Verification delivery failed"));
    }
    await revoke(req.cookies.get(cookieName)?.value);
    return sessionResponse(req, result.token, result.maxAge);
  } catch (err) {
    return formatErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await revoke(req.cookies.get(cookieName)?.value);
    return sessionResponse(req, "", 0);
  } catch (err) {
    return formatErrorResponse(err);
  }
}
