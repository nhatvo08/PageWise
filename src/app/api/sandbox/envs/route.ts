import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createWorkspaceVenv,
  detectUvBinary,
  discoverPythonEnvironments,
  getPythonKernelManager,
  getSandboxCapabilitiesStatus,
  installRequirementsFile,
  listInstalledPythonPackages,
  managePythonPackages,
  pythonEnvActionSchema,
} from "@/features/sandbox/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const sessionId = url.searchParams.get("sessionId") || undefined;
  const includePackages = url.searchParams.get("packages") === "1";
  const forceRefresh = url.searchParams.get("refresh") === "1";

  const caps = getSandboxCapabilitiesStatus();
  if (!caps.localRuntimeAllowedByEnv || !caps.localRuntimeEnabled) {
    return NextResponse.json({ environments: [], packages: [], uv: { available: false, version: null } });
  }

  const activeExe = sessionId ? getPythonKernelManager().getActiveExecutable(sessionId) : null;
  const environments = discoverPythonEnvironments({
    sessionId,
    activeExecutable: activeExe,
    forceRefresh,
  });
  const active = environments.find((e) => e.isActive) ?? environments[0];
  const packages =
    includePackages && active ? await listInstalledPythonPackages(active.executable) : [];
  const uv = detectUvBinary(forceRefresh);

  return NextResponse.json({ environments, packages, uv: { available: uv.available, version: uv.version } });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = pythonEnvActionSchema.parse(await req.json());
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const push = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // ignore closed stream
        }
      };
      const onLog = (text: string) => push({ type: "log", text });

      try {
        if (parsed.action === "create_venv") {
          const res = await createWorkspaceVenv({
            sessionId: parsed.sessionId,
            baseExecutable: parsed.baseExecutable,
            onLog,
          });
          push({ type: "done", ok: res.ok, executable: res.executable, usedUv: res.usedUv });
        } else if (parsed.action === "install_dev_tools") {
          const res = await managePythonPackages({
            sessionId: parsed.sessionId,
            action: "install",
            packages: ["jedi", "ruff", "pytest"],
            executable: parsed.executable,
            onLog,
          });
          push({ type: "done", ok: res.ok, usedUv: res.usedUv });
        } else if (parsed.action === "install_requirements") {
          const res = await installRequirementsFile({
            scope: { sessionId: parsed.sessionId, projectId: parsed.projectId },
            requirementsPath: parsed.requirementsPath,
            executable: parsed.executable,
            onLog,
          });
          push({ type: "done", ok: res.ok, usedUv: res.usedUv, packages: res.packages });
        } else {
          const res = await managePythonPackages({
            sessionId: parsed.sessionId,
            action: parsed.action,
            packages: parsed.packages,
            executable: parsed.executable,
            onLog,
          });
          push({ type: "done", ok: res.ok, usedUv: res.usedUv });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        push({ type: "log", text: `\nError: ${msg}\n` });
        push({ type: "done", ok: false, error: msg });
      } finally {
        try {
          controller.close();
        } catch {
          // closed
        }
      }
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
