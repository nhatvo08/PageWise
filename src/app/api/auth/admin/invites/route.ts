import { NextRequest, NextResponse } from "next/server";
import {
  createInvite,
  createInviteSchema,
  currentAccount,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function POST(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (account.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = createInviteSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await createInvite({
      createdBy: account.id,
      email: input.email,
      role: input.role,
      maxUses: input.maxUses,
      expiresInDays: input.expiresInDays,
    });
    return NextResponse.json(result, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
