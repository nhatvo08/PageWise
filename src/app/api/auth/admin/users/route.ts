import { NextRequest, NextResponse } from "next/server";
import {
  currentAccount,
  getRegistrationMode,
  listAdminUsers,
  listInvites,
} from "@/features/auth/server";
import { formatErrorResponse } from "@/shared/api/route-handler";

export async function GET(req: NextRequest) {
  try {
    const account = await currentAccount();
    if (!account) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (account.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const q = req.nextUrl.searchParams.get("q") || "";
    const raw = req.nextUrl.searchParams.get("page");
    const page = raw !== null && /^\d{1,6}$/.test(raw) ? Number(raw) : undefined;
    const [users, invites, registrationMode] = await Promise.all([
      listAdminUsers(q, page),
      listInvites(),
      getRegistrationMode(),
    ]);
    return NextResponse.json(
      { users: page === undefined ? users : users.slice(0, 20), invites, registrationMode, ...(page !== undefined && { hasMore: users.length > 20 }) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return formatErrorResponse(err);
  }
}
