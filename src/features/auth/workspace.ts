import { NextResponse } from "next/server";
import { runWorkspace } from "@/db/workspace";
import { WorkspaceFull } from "@/db/cloud-files";
import { accountQuery } from "@/db/accounts";
import { verifyClipperToken } from "@/lib/security/request-guard";
import { currentAccount, verificationRequired } from "./service";

export async function withAuthenticatedWorkspace(req: Request | undefined, handler: () => Promise<Response>) {
  const clipper = process.env.PAGEWISE_CLIPPER_TOKEN;
  const owner = process.env.PAGEWISE_CLIPPER_OWNER_ID;
  const clipperRequest = req && new URL(req.url).pathname === "/api/clipper";
  const user = clipperRequest && clipper && owner &&
      verifyClipperToken(req.headers.get("x-pagewise-clipper-token"), clipper)
    ? await accountQuery<{ id: string }>("SELECT id FROM pw_users WHERE id = $1 AND status = 'active' AND ($2 = 0 OR email_verified_at > 0)", [owner, verificationRequired() ? 1 : 0])
    : await currentAccount();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const path = req ? new URL(req.url).pathname : "";
  const write = (req?.method !== "GET" && req?.method !== "HEAD")
    || /^\/api\/documents\/[^/]+\/?$/.test(path);
  try {
    // Stop only signals an in-memory run. Waiting for the producer's workspace
    // write lock here would block cancellation until generation already ended.
    const streamControl = (path === "/api/chat/stream" || path === "/api/ai/chat") &&
      req?.method !== "POST";
    return await runWorkspace(user.id, path, write && !streamControl, handler);
  } catch (error) {
    if (error instanceof WorkspaceFull) {
      return NextResponse.json({ error: "Workspace exceeds 96 MiB" }, { status: 413 });
    }
    if ((error as { code?: string })?.code === "55P03") {
      return NextResponse.json({ error: "Workspace is busy, please retry" }, { status: 503 });
    }
    throw error;
  }
}

export function renderWorkspace<T>(owner: string, render: () => T) {
  return runWorkspace(owner, "/reader", true, async () => render());
}
