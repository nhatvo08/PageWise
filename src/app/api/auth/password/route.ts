import { NextRequest, NextResponse } from "next/server";
import {
  changePassword,
  changePasswordSchema,
  cookieName,
  currentAccount,
  setInitialPassword,
  setPasswordSchema,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = changePasswordSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await changePassword({
      userId: account.id,
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
      currentSessionToken: req.cookies.get(cookieName)?.value,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = setPasswordSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await setInitialPassword(account.id, input.newPassword);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
