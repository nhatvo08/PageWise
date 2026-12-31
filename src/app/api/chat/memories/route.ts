import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  deleteMemoryEntry,
  listMemoryEntries,
  resolveActiveMemories,
  upsertMemoryEntry,
} from "@/features/chat/server";

const upsertMemorySchema = z.object({
  id: z.string().max(120).optional(),
  scope: z.enum(["global", "project"]).optional().default("global"),
  projectId: z.string().max(120).nullable().optional(),
  category: z.enum(["preference", "fact", "decision", "workflow"]).optional().default("fact"),
  content: z.string().trim().min(2).max(600),
  sourceSessionId: z.string().max(120).nullable().optional(),
  sourceMessageId: z.string().max(120).nullable().optional(),
  provenance: z.enum(["manual", "auto_extracted"]).optional().default("manual"),
  pinned: z.boolean().optional(),
  confidence: z.number().int().min(10).max(100).optional(),
});

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const mode = url.searchParams.get("mode");
  const scope = url.searchParams.get("scope") as "global" | "project" | null;
  const projectId = url.searchParams.get("projectId");

  if (mode === "active") {
    const memories = resolveActiveMemories({ projectId });
    return NextResponse.json({ memories });
  }
  const memories = listMemoryEntries({
    ...(scope === "global" || scope === "project" ? { scope } : {}),
    ...(projectId ? { projectId } : {}),
  });
  return NextResponse.json({ memories });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = upsertMemorySchema.parse(await req.json());
  const memory = upsertMemoryEntry(parsed);
  return NextResponse.json({ ok: true, memory });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) throw new ApiError(400, "id query parameter is required");
  const deleted = deleteMemoryEntry(id);
  if (!deleted) throw new ApiError(404, "Memory entry not found");
  return NextResponse.json({ ok: true, id });
});
