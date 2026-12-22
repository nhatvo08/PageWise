import { NextRequest, NextResponse } from "next/server";
import {
  currentAccount,
  getAppOrigin,
  requestEmailChange,
  requestEmailChangeSchema,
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
    const input = requestEmailChangeSchema.parse(JSON.parse(raw.toString("utf8")));
    const locale = req.cookies.get("pw_locale")?.value === "en" ? "en" : "vi";
    const result = await requestEmailChange({
      userId: account.id,
      newEmail: input.newEmail,
      currentPassword: input.currentPassword,
      origin: getAppOrigin(req),
      locale,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { ok: true, delivered: result.delivered },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return formatErrorResponse(err);
  }
}
