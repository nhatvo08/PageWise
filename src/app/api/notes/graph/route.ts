import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { buildVaultGraph } from "@/features/notes/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const depthRaw = parseInt(searchParams.get("depth") || "1", 10);
  const graph = buildVaultGraph({
    centerNoteId: searchParams.get("centerNoteId"),
    depth: Number.isNaN(depthRaw) ? 1 : depthRaw,
    includeTags: searchParams.get("includeTags") !== "false",
    includeDocuments: searchParams.get("includeDocuments") !== "false",
    includeGhosts: searchParams.get("includeGhosts") !== "false",
    includeOrphans: searchParams.get("includeOrphans") !== "false",
  });
  return NextResponse.json(graph);
});
