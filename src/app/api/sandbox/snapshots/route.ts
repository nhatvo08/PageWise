import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createSandboxSnapshot,
  deleteSandboxSnapshot,
  listSandboxSnapshots,
  restoreSandboxSnapshot,
  sandboxSnapshotActionSchema,
} from "@/features/sandbox/server";

const getSchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const { sessionId } = getSchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
  });
  return NextResponse.json({ snapshots: listSandboxSnapshots(sessionId) });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = sandboxSnapshotActionSchema.parse(await req.json());

  if (parsed.action === "create") {
    const snapshot = createSandboxSnapshot({
      scope: { sessionId: parsed.sessionId, projectId: parsed.projectId },
      label: parsed.label,
      source: parsed.source,
    });
    return NextResponse.json({ snapshot });
  }

  if (parsed.action === "restore") {
    const result = restoreSandboxSnapshot({
      scope: { sessionId: parsed.sessionId, projectId: parsed.projectId },
      snapshotId: parsed.snapshotId,
    });
    return NextResponse.json({ ok: true, ...result });
  }

  const deleted = deleteSandboxSnapshot(parsed.sessionId, parsed.snapshotId);
  if (!deleted) throw new ApiError(404, "Snapshot not found.");
  return NextResponse.json({ ok: true });
});
