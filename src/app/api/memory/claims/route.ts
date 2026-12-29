import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  createClaimSchema,
  createKnowledgeClaim,
  listKnowledgeClaims,
  type ClaimStance,
  type ClaimStatus,
} from "@/features/memory/server";

const MAX_MEMORY_JSON_BYTES = 128 * 1024;

export const GET = withApiHandler(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const status = (sp.get("status") || "all") as ClaimStatus | "all";
  const stance = (sp.get("stance") || "all") as ClaimStance | "all";
  const documentId = sp.get("documentId") || undefined;
  const noteId = sp.get("noteId") || undefined;
  const conceptId = sp.get("conceptId") || undefined;
  return Response.json({
    claims: listKnowledgeClaims({ status, stance, documentId, noteId, conceptId }),
  });
});

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_MEMORY_JSON_BYTES);
  const input = createClaimSchema.parse(JSON.parse(buf.toString("utf8")) as unknown);
  return Response.json(createKnowledgeClaim(input), { status: 201 });
});
