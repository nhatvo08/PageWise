import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  getPythonKernelManager,
  kernelControlRequestSchema,
} from "@/features/sandbox/server";

export const POST = withApiHandler(async (req: Request) => {
  const parsed = kernelControlRequestSchema.parse(await req.json());
  const mgr = getPythonKernelManager();

  if (parsed.action === "interrupt") {
    const ok = await mgr.interruptKernel(parsed.sessionId);
    return NextResponse.json({ ok });
  }
  if (parsed.action === "stdin_reply") {
    const ok = await mgr.sendStdin(parsed.sessionId, parsed.value);
    return NextResponse.json({ ok });
  }
  if (parsed.action === "reset") {
    const ok = await mgr.resetKernel(parsed.sessionId, parsed.hard);
    return NextResponse.json({ ok });
  }
  if (parsed.action === "debug_cmd") {
    const ok = await mgr.sendDebugCommand(
      parsed.sessionId,
      parsed.command,
      parsed.breakpoints
    );
    return NextResponse.json({ ok });
  }
  if (parsed.action === "switch_interpreter") {
    const stats = await mgr.switchInterpreter(parsed.sessionId, parsed.executable);
    return NextResponse.json({ ok: true, stats });
  }
  if (parsed.action === "stats") {
    const stats = await mgr.getStats({
      sessionId: parsed.sessionId,
      projectId: parsed.projectId,
    });
    return NextResponse.json({ stats });
  }
  if (parsed.action === "inspect_vars") {
    const variables = await mgr.inspectVariables({
      sessionId: parsed.sessionId,
      projectId: parsed.projectId,
    });
    return NextResponse.json({ variables });
  }
  const df = await mgr.inspectDataFrame({
    scope: { sessionId: parsed.sessionId, projectId: parsed.projectId },
    name: parsed.name,
    offset: parsed.offset,
    limit: parsed.limit,
    sortCol: parsed.sortCol,
    sortDir: parsed.sortDir,
    filter: parsed.filter,
  });
  return NextResponse.json(df);
});
