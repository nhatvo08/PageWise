import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  createKnowledgeEdge,
  createKnowledgeEdgeSchema,
  deleteKnowledgeEdge,
  listKnowledgeEdges,
  type KnowledgeEdgeRelation,
} from "@/features/memory/server";

const MAX_MEMORY_JSON_BYTES = 64 * 1024;

export const GET = withApiHandler(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const relationType = (sp.get("relationType") || undefined) as
    | KnowledgeEdgeRelation
    | undefined;
  const entityId = sp.get("entityId") || undefined;
  return Response.json({ edges: listKnowledgeEdges({ relationType, entityId }) });
});

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_MEMORY_JSON_BYTES);
  const input = createKnowledgeEdgeSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  return Response.json(createKnowledgeEdge(input), { status: 201 });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const id = new URL(req.url).searchParams.get("id")?.trim();
  if (!id) throw new ApiError(400, "Edge id is required");
  deleteKnowledgeEdge(id);
  return Response.json({ ok: true });
});
