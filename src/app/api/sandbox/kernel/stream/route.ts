import { withApiHandler } from "@/shared/api/route-handler";
import {
  getPythonKernelManager,
  kernelStreamRequestSchema,
} from "@/features/sandbox/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (req: Request) => {
  const parsed = kernelStreamRequestSchema.parse(await req.json());
  const scope = { sessionId: parsed.sessionId, projectId: parsed.projectId };
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const push = (event: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const onAbort = () => {
        closed = true;
        void getPythonKernelManager().interruptKernel(parsed.sessionId);
      };
      req.signal.addEventListener("abort", onAbort, { once: true });

      try {
        await getPythonKernelManager().streamExecute({
          scope,
          code: parsed.code,
          entryFile: parsed.entryFile,
          mode: parsed.mode,
          breakpoints: parsed.breakpoints,
          timeoutSec: parsed.timeoutSec,
          trigger: "user",
          onEvent: push,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        push({ type: "stderr", text: msg });
        push({ type: "done", outcome: "error", durationMs: 0, error: msg });
      } finally {
        req.signal.removeEventListener("abort", onAbort);
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
