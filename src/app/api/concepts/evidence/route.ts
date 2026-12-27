import { NextResponse } from "next/server";
import {
  recordLearningEvidence,
  recordMisconception,
} from "@/features/concepts/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  if (body && typeof body === "object" && body.kind === "misconception") {
    const res = recordMisconception(body);
    return NextResponse.json({ ok: true, id: res.id }, { status: 201 });
  }
  const res = recordLearningEvidence(body);
  return NextResponse.json({ ok: true, ...res }, { status: 201 });
});
