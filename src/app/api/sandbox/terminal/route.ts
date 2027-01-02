import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  getLocalTerminalManager,
  sandboxScopeQuerySchema,
  terminalActionSchema,
} from "@/features/sandbox/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const parsed = sandboxScopeQuerySchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
    projectId: url.searchParams.get("projectId") || undefined,
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (ev: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const { replay, unsubscribe } = getLocalTerminalManager().subscribe(parsed, send);
      for (const item of replay) send(item);

      const keepAlive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 25_000);

      req.signal.addEventListener(
        "abort",
        () => {
          closed = true;
          clearInterval(keepAlive);
          unsubscribe();
          try {
            controller.close();
          } catch {
            // closed
          }
        },
        { once: true }
      );
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = terminalActionSchema.parse(await req.json());
  const mgr = getLocalTerminalManager();

  if (parsed.action === "interrupt") {
    return NextResponse.json({ ok: mgr.interruptSession(parsed.sessionId) });
  }
  if (parsed.action === "restart") {
    mgr.destroySession(parsed.sessionId);
    mgr.ensureSession({ sessionId: parsed.sessionId, projectId: parsed.projectId });
    return NextResponse.json({ ok: true });
  }
  const res = mgr.sendInput(
    { sessionId: parsed.sessionId, projectId: parsed.projectId },
    parsed.data
  );
  if (!res.ok) {
    throw new ApiError(400, res.error || "Command blocked by sandbox policy.");
  }
  return NextResponse.json({ ok: true });
});
