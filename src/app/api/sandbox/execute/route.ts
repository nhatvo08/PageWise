import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { executeSandboxedJavaScript } from "@/lib/ai/fallback-tools";
import {
  buildUnifiedJsBridge,
  executeLocalPythonCode,
  executeLocalSandboxCommand,
  executeSandboxSql,
  inspectSandboxSqlSchema,
  recordSandboxRun,
  sandboxExecuteRequestSchema,
} from "@/features/sandbox/server";

export const POST = withApiHandler(async (req: Request) => {
  const parsed = sandboxExecuteRequestSchema.parse(await req.json());
  const scope = { sessionId: parsed.sessionId, projectId: parsed.projectId };

  if (parsed.runtime === "sql_schema") {
    return NextResponse.json({ tables: inspectSandboxSqlSchema(scope) });
  }

  if (parsed.runtime === "sql") {
    const res = executeSandboxSql({
      scope,
      sql: parsed.sql,
      exportCsvPath: parsed.exportCsvPath,
    });
    recordSandboxRun({
      sessionId: parsed.sessionId,
      runtime: "sql",
      trigger: "user",
      entryFile: parsed.exportCsvPath ?? "",
      code: parsed.sql,
      outcome: res.ok ? "ok" : "error",
      stdout: res.ok
        ? `${res.tables.length} result set(s), ${res.tables.reduce((s, t) => s + t.rowCount, 0)} rows`
        : "",
      stderr: res.error ?? "",
      durationMs: res.durationMs,
      artifacts: { tables: res.tables },
    });
    return NextResponse.json(res);
  }

  if (parsed.runtime === "server_js") {
    const startedAt = Date.now();
    const { bridge, writtenFiles } = buildUnifiedJsBridge(scope);
    const res = executeSandboxedJavaScript(parsed.code, 8_000, bridge);
    const durationMs = Date.now() - startedAt;
    recordSandboxRun({
      sessionId: parsed.sessionId,
      runtime: "server_js",
      trigger: "user",
      entryFile: parsed.entryFile ?? "",
      code: parsed.code,
      outcome: res.ok ? "ok" : "error",
      stdout: res.stdout,
      stderr: res.stderr,
      durationMs,
      artifacts: {
        outputFiles: writtenFiles.map((f) => ({
          fileName: f.fileName,
          relativePath: f.relativePath,
          url: f.url,
          size: f.size,
        })),
      },
    });
    return NextResponse.json({ ...res, durationMs, writtenFiles });
  }

  if (parsed.runtime === "python_local") {
    const res = await executeLocalPythonCode({
      scope,
      code: parsed.code,
      entryFile: parsed.entryFile,
      timeoutSec: parsed.timeoutSec,
    });
    recordSandboxRun({
      sessionId: parsed.sessionId,
      runtime: "python_local",
      trigger: "user",
      entryFile: parsed.entryFile ?? "",
      code: parsed.code,
      outcome: res.outcome,
      stdout: res.stdout,
      stderr: res.stderr,
      durationMs: res.durationMs,
      artifacts: {
        images: res.images,
        outputFiles: res.syncedFiles.map((rp) => ({
          fileName: rp.split("/").pop() || rp,
          relativePath: rp,
        })),
      },
    });
    return NextResponse.json(res);
  }

  // local_command
  const res = await executeLocalSandboxCommand({
    scope,
    command: parsed.command,
    timeoutSec: parsed.timeoutSec,
  });
  recordSandboxRun({
    sessionId: parsed.sessionId,
    runtime: "local_command",
    trigger: "user",
    code: parsed.command,
    outcome: res.timedOut ? "timeout" : res.ok ? "ok" : "error",
    stdout: res.stdout,
    stderr: res.stderr,
    durationMs: res.durationMs,
    artifacts: {
      outputFiles: res.syncedFiles.map((rp) => ({
        fileName: rp.split("/").pop() || rp,
        relativePath: rp,
      })),
    },
  });
  return NextResponse.json(res);
});
