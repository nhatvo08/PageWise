import { configuredAppOrigin, isEmailDeliveryConfigured, verificationRequired } from "@/features/auth/server";
import { NextResponse } from "next/server";
import { accountQuery, cloudEnabled } from "@/db/accounts";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (process.env.PAGEWISE_PUBLIC === "1") {
      const configured = configuredAppOrigin();
      const origin = new URL(configured);
      if (origin.protocol !== "https:" || origin.origin !== configured ||
          (process.env.PAGEWISE_SECRET?.trim().length ?? 0) < 32 ||
          (verificationRequired() && !isEmailDeliveryConfigured())) {
        throw new Error("Incomplete public configuration");
      }
    }
    if (cloudEnabled()) {
      await accountQuery("SELECT u.id, s.digest, f.size, a.hits FROM pw_users u, pw_sessions s, pw_files f, pw_attempts a, pw_uploads p LIMIT 0");
    } else {
      await accountQuery("SELECT role, status, email_verified_at FROM pw_users LIMIT 0");
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
