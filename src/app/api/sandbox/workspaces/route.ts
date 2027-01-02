import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createSandboxWorkspace,
  deleteSandboxWorkspace,
  getOrCreateDefaultSandboxWorkspace,
  getPythonKernelManager,
  getLocalTerminalManager,
  listSandboxWorkspaces,
  sandboxWorkspaceCreateSchema,
  sandboxWorkspaceUpdateSchema,
  updateSandboxWorkspace,
} from "@/features/sandbox/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const ensureDefault = url.searchParams.get("ensureDefault") === "1";
  const locale = url.searchParams.get("locale") === "en" ? "en" : "vi";

  let workspaces = listSandboxWorkspaces();
  if (ensureDefault && workspaces.length === 0) {
    getOrCreateDefaultSandboxWorkspace(locale);
    workspaces = listSandboxWorkspaces();
  }
  return NextResponse.json({ workspaces });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = sandboxWorkspaceCreateSchema.parse(await req.json());
  const workspace = createSandboxWorkspace(parsed);
  return NextResponse.json({ workspace }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const parsed = sandboxWorkspaceUpdateSchema.parse(await req.json());
  const workspace = updateSandboxWorkspace(parsed);
  if (!workspace) {
    throw new ApiError(404, "Sandbox workspace not found.");
  }
  return NextResponse.json({ workspace });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id")?.trim();
  if (!id) throw new ApiError(400, "Workspace id is required.");

  const all = listSandboxWorkspaces();
  const target = all.find((w) => w.id === id);
  if (!target) throw new ApiError(404, "Sandbox workspace not found.");

  getPythonKernelManager().destroyKernel(target.sessionId);
  getLocalTerminalManager().destroySession(target.sessionId);
  deleteSandboxWorkspace(id);
  return NextResponse.json({ ok: true });
});
