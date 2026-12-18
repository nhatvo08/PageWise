import { workspaceScope } from "@/db/data-dir";
import { runWorkspace } from "@/db/workspace";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  bindStandaloneCompareTurn,
  cancelStandaloneSessionTurn,
  cleanupPreparedCompareUserMessage,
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
    result = prepareCompareTurn(parsed);
    bindStandaloneCompareTurn(lock, result.compareGroupId);
    const owner = workspaceScope.getStore()?.owner;
    const cleanup = () => cleanupPreparedCompareUserMessage(parsed.sessionId, result.userMessageId);
    lock.onDispose = () => {
      if (!owner || !workspaceScope.getStore()?.closed) return cleanup();
      void runWorkspace(owner, "/api/chat/compare/prepare", true, async () => cleanup())
        .catch(err => console.error("Compare cleanup failed", err));
    };
  } catch (err) {
    cancelStandaloneSessionTurn(lock);
    throw err;
  }
  return NextResponse.json(result, { status: 201 });
});
