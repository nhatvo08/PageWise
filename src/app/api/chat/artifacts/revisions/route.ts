import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createArtifactRevision,
  createArtifactRevisionSchema,
  deleteArtifactRevision,
  listArtifactRevisions,
} from "@/features/artifacts/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) throw new ApiError(400, "sessionId required");
  const artifactKey = searchParams.get("artifactKey") || undefined;
  const revisions = listArtifactRevisions(sessionId, artifactKey);
  return NextResponse.json({ revisions });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createArtifactRevisionSchema.parse(body);
  const revision = createArtifactRevision(parsed);
  return NextResponse.json({ revision }, { status: 201 });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) throw new ApiError(400, "id required");
  deleteArtifactRevision(id);
  return NextResponse.json({ ok: true });
});
