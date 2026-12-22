import { NextRequest, NextResponse } from "next/server";
import {
  currentAccount,
  getAppOrigin,
  googleOAuthCookie,
  isGoogleOAuthEnabled,
  sessionCookieOptions,
  startGoogleOAuth,
} from "@/features/auth/server";

export async function GET(req: NextRequest) {
  const origin = getAppOrigin(req);
  if (!isGoogleOAuthEnabled()) {
    return NextResponse.redirect(`${origin}/login?error=oauth_disabled`);
  }
  const modeParam = req.nextUrl.searchParams.get("mode");
  const mode = modeParam === "link" ? "link" : "login";
  let userId: string | undefined;
  if (mode === "link") {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.redirect(`${origin}/login?next=/settings?tab=account-security`);
    }
    userId = account.id;
  }

  const { authorizationUrl, stateCookieValue } = startGoogleOAuth({
    req,
    mode,
    next: req.nextUrl.searchParams.get("next"),
    userId,
  });

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set(googleOAuthCookie, stateCookieValue, sessionCookieOptions(req, 600));
  return response;
}
