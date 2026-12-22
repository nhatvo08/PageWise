import { NextRequest, NextResponse } from "next/server";
import {
  completeGoogleCallback,
  cookieName,
  getAppOrigin,
  getClientIp,
  googleLinkCookie,
  googleOAuthCookie,
  isGoogleOAuthEnabled,
  sessionCookieOptions,
} from "@/features/auth/server";

export async function GET(req: NextRequest) {
  const origin = getAppOrigin(req);
  if (!isGoogleOAuthEnabled()) {
    return NextResponse.redirect(`${origin}/login?error=oauth_disabled`);
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  const code = req.nextUrl.searchParams.get("code") || "";
  const state = req.nextUrl.searchParams.get("state") || "";
  if (oauthError || !code || !state) {
    const response = NextResponse.redirect(`${origin}/login?error=oauth_cancelled`);
    response.cookies.set(googleOAuthCookie, "", sessionCookieOptions(req, 0));
    return response;
  }

  const result = await completeGoogleCallback({
    req,
    code,
    state,
    stateCookieRaw: req.cookies.get(googleOAuthCookie)?.value,
    meta: {
      userAgent: req.headers.get("user-agent"),
      ip: getClientIp(req),
      rememberMe: true,
    },
  });

  if (result.kind === "error") {
    const target = `${origin}${result.next}${result.next.includes("?") ? "&" : "?"}error=${encodeURIComponent(result.code)}`;
    const response = NextResponse.redirect(target);
    response.cookies.set(googleOAuthCookie, "", sessionCookieOptions(req, 0));
    return response;
  }

  if (result.kind === "linked") {
    const target = `${origin}${result.next}${result.next.includes("?") ? "&" : "?"}google=linked`;
    const response = NextResponse.redirect(target);
    response.cookies.set(googleOAuthCookie, "", sessionCookieOptions(req, 0));
    return response;
  }

  if (result.kind === "needs_password_link") {
    const response = NextResponse.redirect(
      `${origin}/login?link=google&email=${encodeURIComponent(result.email)}`
    );
    response.cookies.set(googleOAuthCookie, "", sessionCookieOptions(req, 0));
    response.cookies.set(
      googleLinkCookie,
      result.pendingCookieValue,
      sessionCookieOptions(req, 600)
    );
    return response;
  }

  const response = NextResponse.redirect(`${origin}${result.next}`);
  response.cookies.set(googleOAuthCookie, "", sessionCookieOptions(req, 0));
  response.cookies.set(cookieName, result.token, sessionCookieOptions(req, result.maxAge));
  return response;
}
