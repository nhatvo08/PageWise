import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createConceptEdge,
  createConceptEdgeSchema,
  deleteConceptEdge,
  extractDeterministicConceptCandidates,
  listConceptEdgesForDocument,
} from "@/features/concepts/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    throw new ApiError(400, "documentId required");
  }
  const edges = listConceptEdgesForDocument(documentId);
  const includeCandidates = searchParams.get("includeCandidates") === "true";
  const candidates = includeCandidates
    ? extractDeterministicConceptCandidates(documentId)
    : undefined;
  return NextResponse.json({ edges, ...(candidates ? { candidates } : {}) });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createConceptEdgeSchema.parse(body);
  const edge = createConceptEdge(parsed);
  return NextResponse.json({ edge }, { status: 201 });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const edgeId = searchParams.get("edgeId");
  if (!edgeId) {
    throw new ApiError(400, "edgeId required");
  }
  const result = deleteConceptEdge(edgeId);
  return NextResponse.json(result);
});
