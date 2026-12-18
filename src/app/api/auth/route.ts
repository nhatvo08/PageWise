import { NextRequest, NextResponse } from "next/server";
import { authenticate, cookieName, credentialsSchema, lifetime, revoke } from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

function sessionResponse(token: string) {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(cookieName, token, {
    httpOnly: true, sameSite: "lax", path: "/",
    secure: Boolean(process.env.VERCEL) || process.env.NODE_ENV === "production",
    maxAge: token ? lifetime : 0,
  });
  return response;
}

export async function POST(req: NextRequest) {
  try {
    if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return NextResponse.json({ error: "Expected JSON" }, { status: 415 });
    }
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = credentialsSchema.parse(JSON.parse(raw.toString("utf8")));
    const source = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") || "unknown" : "local";
    const result = await authenticate(input, source);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    await revoke(req.cookies.get(cookieName)?.value);
    return sessionResponse(result.token);
  } catch (err) {
    return formatErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await revoke(req.cookies.get(cookieName)?.value);
    return sessionResponse("");
  } catch (err) {
    return formatErrorResponse(err);
  }
}
