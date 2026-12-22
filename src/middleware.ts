import { NextRequest, NextResponse } from "next/server";
import {
  buildClipperCorsHeaders,
  evaluateApiMutation,
  getBasicAuthConfig,
  verifyBasicAuth,
  verifyClipperToken,
} from "@/lib/security/request-guard";
import { MAX_REQUEST_BODY_BYTES } from "@/lib/security/body-limits";

const MAX_API_BODY_BYTES = MAX_REQUEST_BODY_BYTES;

function unauthorizedResponse(): NextResponse {
  return new NextResponse("Authentication required", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="PageWise", charset="UTF-8"',
      "Cache-Control": "no-store",
    },
  });
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isClipper = pathname === "/api/clipper" || pathname.startsWith("/api/clipper/");
  const clipperToken = process.env.PAGEWISE_CLIPPER_TOKEN || "";

  // Basic Auth is optional locally and recommended when exposing PageWise to a
  // LAN. Preflight requests never carry credentials and are harmless.
  if (req.method !== "OPTIONS") {
    const auth = getBasicAuthConfig();
    if (auth.mode === "misconfigured") {
      return new NextResponse("Authentication is misconfigured", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (auth.mode === "enabled") {
      const clipperAllowedByToken =
        isClipper &&
        Boolean(clipperToken) &&
        verifyClipperToken(req.headers.get("x-pagewise-clipper-token"), clipperToken);
      if (
        !clipperAllowedByToken &&
        !verifyBasicAuth(req.headers.get("authorization"), auth.user, auth.pass)
      ) {
        return unauthorizedResponse();
      }
    }
  }

  if (pathname.startsWith("/api/")) {
    const clipperCorsHeaders = isClipper
      ? buildClipperCorsHeaders(req.headers.get("origin"))
      : {};
    const contentLength = Number(req.headers.get("content-length") || "0");
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_API_BODY_BYTES &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase())
    ) {
      return NextResponse.json(
        { error: "Request body exceeds maximum allowed size" },
        { status: 413, headers: clipperCorsHeaders }
      );
    }

    const guard = evaluateApiMutation({
      method: req.method,
      headers: req.headers,
      pathname,
      requestHost: req.headers.get("host") || req.nextUrl.host,
    });
    if (!guard.ok) {
      return NextResponse.json(
        { error: guard.message },
        { status: guard.status, headers: clipperCorsHeaders }
      );
    }

    if (
      isClipper &&
      req.method !== "OPTIONS" &&
      clipperToken &&
      !verifyClipperToken(req.headers.get("x-pagewise-clipper-token"), clipperToken)
    ) {
      return NextResponse.json(
        { error: "Invalid or missing clipper token" },
        { status: 401, headers: clipperCorsHeaders }
      );
    }
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pw-pathname", pathname);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
