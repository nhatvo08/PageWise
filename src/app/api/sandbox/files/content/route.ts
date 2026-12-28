import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { readSandboxFileText } from "@/features/sandbox/server";

const querySchema = z.object({
  sessionId: z.string().trim().min(1).max(120),
  projectId: z.string().trim().min(1).max(120).optional(),
  path: z.string().trim().min(1).max(240),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const parsed = querySchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
    projectId: url.searchParams.get("projectId") || undefined,
    path: url.searchParams.get("path") ?? "",
  });

  try {
    const result = readSandboxFileText(
      { sessionId: parsed.sessionId, projectId: parsed.projectId },
      parsed.path
    );
    return NextResponse.json(result);
  } catch (err) {
    throw new ApiError(
      404,
      err instanceof Error ? err.message : "Could not read sandbox file"
    );
  }
});
