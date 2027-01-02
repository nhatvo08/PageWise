import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  formatPythonCodeWithRuff,
  getPythonKernelManager,
  getSandboxCapabilitiesStatus,
  pythonLspRequestSchema,
  runRuffDiagnostics,
} from "@/features/sandbox/server";

export const POST = withApiHandler(async (req: Request) => {
  const parsed = pythonLspRequestSchema.parse(await req.json());
  const caps = getSandboxCapabilitiesStatus();
  if (!caps.localRuntimeEnabled || !caps.localPythonAvailable) {
    if (parsed.action === "complete") return NextResponse.json({ items: [] });
    if (parsed.action === "hover") return NextResponse.json({ result: { found: false } });
    if (parsed.action === "diagnostics") return NextResponse.json({ diagnostics: [] });
    return NextResponse.json({ formatted: parsed.code, changed: false, tool: "none" });
  }

  const mgr = getPythonKernelManager();
  const scope = { sessionId: parsed.sessionId, projectId: parsed.projectId };

  if (parsed.action === "complete") {
    const items = await mgr.complete({
      scope,
      code: parsed.code,
      line: parsed.line,
      col: parsed.col,
      filePath: parsed.filePath,
    });
    return NextResponse.json({ items });
  }

  if (parsed.action === "hover") {
    const result = await mgr.hover({
      scope,
      code: parsed.code,
      line: parsed.line,
      col: parsed.col,
      filePath: parsed.filePath,
    });
    return NextResponse.json({ result });
  }

  if (parsed.action === "diagnostics") {
    const [syntaxDiags, ruffDiags] = await Promise.all([
      mgr.diagnostics({ scope, code: parsed.code, filePath: parsed.filePath }).catch(() => []),
      Promise.resolve(
        runRuffDiagnostics(mgr.getActiveExecutable(parsed.sessionId), parsed.code, parsed.filePath)
      ),
    ]);
    const diagnostics = [...syntaxDiags, ...ruffDiags].slice(0, 60);
    return NextResponse.json({ diagnostics });
  }

  const formatted = formatPythonCodeWithRuff({
    executable: mgr.getActiveExecutable(parsed.sessionId),
    code: parsed.code,
    filePath: parsed.filePath,
    fix: parsed.fix,
  });
  return NextResponse.json(formatted);
});
