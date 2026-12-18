import { NextResponse } from "next/server";
import { currentAccount } from "@/features/auth/server";
import { appendPart } from "@/features/library/server";
import { cloudEnabled } from "@/db/accounts";
import { parseFormDataWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: Request) {
  try {
    const account = await currentAccount();
    if (!account) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    if (!cloudEnabled()) return NextResponse.json({ error: "Cloud upload unavailable" }, { status: 404 });
    const form = await parseFormDataWithLimit(req, 4 * 1024 ** 2);
    await appendPart(account.id, form);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return formatErrorResponse(error);
  }
}
