import { getSqlite } from "@/db";
import { withApiHandler } from "@/shared/api/route-handler";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const GET = withApiHandler(() => {
  try {
    getSqlite().prepare("SELECT 1 FROM documents LIMIT 1").get();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[PageWise] SQLite unavailable", error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
});
