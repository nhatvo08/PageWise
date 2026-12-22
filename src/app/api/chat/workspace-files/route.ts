import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  deleteWorkspaceFile,
  ingestWorkspaceFiles,
  listWorkspaceFilesForContext,
  pinWorkspaceFileToProject,
} from "@/features/chat/server";

const pinSchema = z.object({
  fileId: z.string().min(1),
  projectId: z.string().min(1),
});

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId")?.trim() || null;
  const projectId = searchParams.get("projectId")?.trim() || null;
  if (!sessionId && !projectId) {
    return NextResponse.json({ files: [] });
  }
  const files = listWorkspaceFilesForContext({ sessionId, projectId });
  return NextResponse.json({ files });
});

export const POST = withApiHandler(async (req: Request) => {
  const form = await req.formData();
  const sessionId = String(form.get("sessionId") ?? "").trim() || null;
  const projectId = String(form.get("projectId") ?? "").trim() || null;
  if (!sessionId && !projectId) {
    throw new ApiError(400, "sessionId or projectId is required");
  }

  const rawFiles = form.getAll("files");
  const rawPaths = form.getAll("paths").map((p) => String(p ?? ""));
  const singleFile = form.get("file");
  const entries: File[] = [];
  for (const item of rawFiles) {
    if (item instanceof File) entries.push(item);
  }
  if (entries.length === 0 && singleFile instanceof File) {
    entries.push(singleFile);
  }
  if (entries.length === 0) {
    throw new ApiError(400, "At least one file is required");
  }

  const prepared = await Promise.all(
    entries.map(async (f, idx) => ({
      buffer: Buffer.from(await f.arrayBuffer()),
      originalName: f.name || `file_${idx + 1}`,
      relativePath: rawPaths[idx]?.trim() || f.name || undefined,
      mimeType: f.type || undefined,
    }))
  );

  const result = await ingestWorkspaceFiles({
    sessionId,
    projectId,
    files: prepared,
  });

  const files = listWorkspaceFilesForContext({ sessionId, projectId });
  return NextResponse.json({ ...result, files });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = pinSchema.parse(await req.json());
  const pinned = pinWorkspaceFileToProject(body.fileId, body.projectId);
  if (!pinned) {
    throw new ApiError(404, "Workspace file not found");
  }
  return NextResponse.json({ file: pinned });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    throw new ApiError(400, "File id is required");
  }
  const deleted = deleteWorkspaceFile(id);
  if (!deleted) {
    throw new ApiError(404, "Workspace file not found");
  }
  return NextResponse.json({ ok: true });
});
