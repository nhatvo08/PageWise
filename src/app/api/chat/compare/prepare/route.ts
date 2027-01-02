import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  bindStandaloneCompareTurn,
  cancelStandaloneSessionTurn,
  prepareCompareTurn,
  prepareCompareTurnSchema,
  prepareStandaloneCompareTurn,
} from "@/features/standalone-chat/server";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = prepareCompareTurnSchema.parse(body);
  // Hold the session turn before inserting the shared user message so a
  // concurrent normal send cannot interleave with this comparison.
  const lock = prepareStandaloneCompareTurn(parsed.sessionId);
  let result: ReturnType<typeof prepareCompareTurn>;
  try {
    result = prepareCompareTurn(parsed, lock);
    bindStandaloneCompareTurn(lock, result.compareGroupId);
  } catch (err) {
    cancelStandaloneSessionTurn(lock);
    throw err;
  }
  return NextResponse.json(result, { status: 201 });
});
