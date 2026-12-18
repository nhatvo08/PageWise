import { NextResponse } from "next/server";
import { accountQuery, cloudEnabled } from "@/db/accounts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (cloudEnabled()) {
      await accountQuery("SELECT u.id, s.digest, f.size, a.hits FROM pw_users u, pw_sessions s, pw_files f, pw_attempts a, pw_uploads p LIMIT 0");
    } else {
      await accountQuery("SELECT id FROM pw_users LIMIT 0");
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
