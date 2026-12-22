import { NextRequest, NextResponse } from "next/server";
import {
  cookieName,
  currentAccount,
  deleteAccountSchema,
  deleteUserAccount,
  getAccountProfile,
  profileUpdateSchema,
  sessionCookieOptions,
  updateAccountProfile,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function GET() {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const profile = await getAccountProfile(account.id);
    if (!profile) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const raw = await readRequestBodyWithLimit(req, 512 * 1024);
    const input = profileUpdateSchema.parse(JSON.parse(raw.toString("utf8")));
    const profile = await updateAccountProfile(account.id, input);
    if (!profile) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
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
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = deleteAccountSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await deleteUserAccount({
      userId: account.id,
      confirmEmail: input.confirmEmail,
      password: input.password,
    });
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
