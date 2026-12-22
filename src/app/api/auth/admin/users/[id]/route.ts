import { NextRequest, NextResponse } from "next/server";
import {
  adminUpdateUserSchema,
  currentAccount,
  updateAdminUser,
} from "@/features/auth/server";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (account.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const { id } = await context.params;
    const raw = await readRequestBodyWithLimit(req, 4096);
    const input = adminUpdateUserSchema.parse(JSON.parse(raw.toString("utf8")));
    const result = await updateAdminUser({
      actorId: account.id,
      targetId: id,
      status: input.status,
      revokeSessions: input.revokeSessions,
      role: input.role,
    });
    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: typeof result.status === "number" ? result.status : 400 }
      );
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return formatErrorResponse(err);
  }
}
