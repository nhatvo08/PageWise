"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchKernelStatsApi,
  fetchKernelVariablesApi,
  interruptPythonKernelApi,
  listPythonEnvsApi,
  pythonFormatCodeApi,
  resetLocalPythonKernelApi,
  sendDebugCommandApi,
  sendKernelStdinApi,
  streamPythonEnvActionApi,
  streamPythonKernelApi,
  switchPythonInterpreterApi,
} from "../ide-api";
import type {
  KernelStatsSnapshot,
  KernelVariableInfo,
  PythonDebugPausedState,
  PythonEnvDescriptor,
  PythonPackageInfo,
} from "../ide-schemas";
import { listSandboxRunsApi } from "../api";
import { dispatchSandboxChanged } from "../runtimes/sandbox-events";
import type { SandboxImageOutput, SandboxRunRecord } from "../schemas";
import type { SandboxConsoleEntry, SandboxOutputTab } from "./useSandboxWorkspaceHelpers";

export function useSandboxIdeState(args: {
  sessionId: string | null;
  projectId?: string | null;
  localPythonReady: boolean;
  appendLog: (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => void;
  setLastError: (err: string | null) => void;
  setLatestImages: React.Dispatch<React.SetStateAction<SandboxImageOutput[]>>;
  setOutputTab: React.Dispatch<React.SetStateAction<SandboxOutputTab>>;
  setRuns: React.Dispatch<React.SetStateAction<SandboxRunRecord[]>>;
}) {
  const {
    sessionId, projectId, localPythonReady, appendLog, setLastError, setLatestImages, setOutputTab, setRuns,
  } = args;

  const [kernelStats, setKernelStats] = useState<KernelStatsSnapshot | null>(null);
  const [variables, setVariables] = useState<KernelVariableInfo[]>([]);
  const [varsLoading, setVarsLoading] = useState(false);
  const [richHtmlBlocks, setRichHtmlBlocks] = useState<string[]>([]);
  const [stdinPrompt, setStdinPrompt] = useState<string | null>(null);
  const [lastDurationMs, setLastDurationMs] = useState<number | null>(null);
  const [breakpoints, setBreakpoints] = useState<Record<string, number[]>>({});
  const [debugPaused, setDebugPaused] = useState<PythonDebugPausedState | null>(null);
  const [environments, setEnvironments] = useState<PythonEnvDescriptor[]>([]);
  const [packages, setPackages] = useState<PythonPackageInfo[]>([]);
  const [uvInfo, setUvInfo] = useState<{ available: boolean; version: string | null }>({ available: false, version: null });
  const [envsLoading, setEnvsLoading] = useState(false);
  const [pkgInstalling, setPkgInstalling] = useState(false);
  const [pkgInstallLog, setPkgInstallLog] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const refreshStatsAndVars = useCallback(async (overrideSid?: string) => {
    const sid = overrideSid ?? sessionId;
    if (!sid || !localPythonReady) return;
    setVarsLoading(true);
    try {
      const [statsRes, varsRes] = await Promise.all([
        fetchKernelStatsApi(sid, projectId).catch(() => null),
        fetchKernelVariablesApi(sid, projectId).catch(() => null),
      ]);
      if (statsRes?.stats) setKernelStats(statsRes.stats);
      if (varsRes?.variables) setVariables(varsRes.variables);
    } finally {
      setVarsLoading(false);
    }
  }, [localPythonReady, projectId, sessionId]);

  const refreshEnvs = useCallback(async (opts?: { includePackages?: boolean; refresh?: boolean }) => {
    if (!localPythonReady) return;
    setEnvsLoading(true);
    try {
      const res = await listPythonEnvsApi({
        sessionId,
        includePackages: opts?.includePackages ?? true,
        refresh: opts?.refresh ?? false,
      });
      setEnvironments(res.environments);
      if (opts?.includePackages !== false) setPackages(res.packages);
      setUvInfo(res.uv);
    } catch {
      // non-fatal
    } finally {
      setEnvsLoading(false);
    }
  }, [localPythonReady, sessionId]);

  useEffect(() => {
    if (localPythonReady && sessionId) {
      void refreshStatsAndVars();
      void refreshEnvs({ includePackages: false });
    }
  }, [localPythonReady, refreshEnvs, refreshStatsAndVars, sessionId]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const runNativePythonStream = useCallback(
    async (opts: {
      sid: string;
      code: string;
      entryFile?: string;
      mode?: "warm" | "clean" | "cell" | "debug";
    }) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setStdinPrompt(null);
      setRichHtmlBlocks([]);
      if (opts.mode === "debug") setOutputTab("debugger");
      else setOutputTab("console");

      let stdoutAcc = "";
      let stderrAcc = "";
      const collectedImages: SandboxImageOutput[] = [];
      let finalOutcome: "ok" | "error" | "timeout" = "ok";
      let durationMs = 0;
      let completed = false;

      try {
        await streamPythonKernelApi({
          sessionId: opts.sid,
          projectId,
          code: opts.code,
          entryFile: opts.entryFile,
          mode: opts.mode ?? "warm",
          breakpoints: opts.mode === "debug" ? breakpoints : undefined,
          signal: ctrl.signal,
          onEvent: (ev) => {
            if (ev.type === "stdout") {
              stdoutAcc += ev.text;
              appendLog("stdout", ev.text, "python_local");
            } else if (ev.type === "stderr") {
              stderrAcc += ev.text;
              appendLog("stderr", ev.text, "python_local");
            } else if (ev.type === "image") {
              collectedImages.push(ev.image);
              setLatestImages([...collectedImages]);
            } else if (ev.type === "rich_html") {
              setRichHtmlBlocks((prev) => [...prev.slice(-4), ev.html]);
            } else if (ev.type === "stdin_request") {
              setStdinPrompt(ev.prompt);
              setOutputTab("console");
            } else if (ev.type === "debug_paused") {
              setDebugPaused(ev.state);
              setOutputTab("debugger");
            } else if (ev.type === "debug_resumed") {
              setDebugPaused(null);
            } else if (ev.type === "synced_files" && ev.files.length > 0) {
              dispatchSandboxChanged({ sessionId: opts.sid, reason: "python-native-sync" });
            } else if (ev.type === "done") {
              setStdinPrompt(null);
              setDebugPaused(null);
              completed = true;
              durationMs = ev.durationMs;
              setLastDurationMs(ev.durationMs);
              finalOutcome = ev.outcome === "interrupted" ? "error" : ev.outcome;
              if (ev.outcome !== "ok" && (ev.error || stderrAcc)) {
                setLastError(ev.error || stderrAcc);
              }
              if (collectedImages.length > 0 && opts.mode !== "debug") {
                setOutputTab("charts");
              }
            }
          },
        });
        if (!completed) throw new Error("Python stream ended before completion.");
      } catch (err) {
        finalOutcome = "error";
        if (!ctrl.signal.aborted) {
          const msg = err instanceof Error ? err.message : String(err);
          stderrAcc += msg;
          appendLog("stderr", msg, "python_local");
          setLastError(msg);
        }
      } finally {
        setStdinPrompt(null);
        setDebugPaused(null);
        if (!ctrl.signal.aborted) {
          abortRef.current = null;
          void refreshStatsAndVars(opts.sid);
          void listSandboxRunsApi(opts.sid).then((r) => setRuns(r.runs)).catch(() => {});
        }
      }

      return {
        outcome: finalOutcome,
        stdout: stdoutAcc,
        stderr: stderrAcc,
        images: collectedImages,
        tables: [],
        durationMs,
      };
    },
    [appendLog, breakpoints, projectId, refreshStatsAndVars, setLastError, setLatestImages, setOutputTab, setRuns]
  );

  const interruptKernel = useCallback(async () => {
    if (!sessionId) return;
    setStdinPrompt(null);
    await interruptPythonKernelApi(sessionId).catch(() => {});
  }, [sessionId]);

  const submitStdin = useCallback(
    async (value: string) => {
      if (!sessionId) return;
      setStdinPrompt(null);
      appendLog("info", `> ${value}`, "python_local");
      await sendKernelStdinApi(sessionId, value).catch(() => {});
    },
    [appendLog, sessionId]
  );

  const resetLocalKernel = useCallback(
    async (hard = false) => {
      if (!sessionId) return;
      setDebugPaused(null);
      setStdinPrompt(null);
      await resetLocalPythonKernelApi(sessionId, hard).catch(() => {});
      setVariables([]);
      void refreshStatsAndVars();
    },
    [refreshStatsAndVars, sessionId]
  );

  const toggleBreakpoint = useCallback((filePath: string, lineNumber: number) => {
    setBreakpoints((prev) => {
      const list = prev[filePath] ?? [];
      const exists = list.includes(lineNumber);
      const nextList = exists
        ? list.filter((n) => n !== lineNumber)
        : [...list, lineNumber].sort((a, b) => a - b);
      const next = { ...prev };
      if (nextList.length === 0) delete next[filePath];
      else next[filePath] = nextList;
      return next;
    });
  }, []);

  const clearBreakpoints = useCallback(() => setBreakpoints({}), []);

  const sendDebugCmd = useCallback(
    async (command: "continue" | "next" | "step" | "return" | "stop") => {
      if (!sessionId) return;
      await sendDebugCommandApi({ sessionId, command, breakpoints }).catch(() => {});
    },
    [breakpoints, sessionId]
  );

  const switchInterpreter = useCallback(
    async (executable: string) => {
      if (!sessionId) return;
      const res = await switchPythonInterpreterApi(sessionId, executable);
      setKernelStats(res.stats);
      setVariables([]);
      await refreshEnvs({ includePackages: true, refresh: true });
    },
    [refreshEnvs, sessionId]
  );

  const runEnvStreamAction = useCallback(
    async (payload: Record<string, unknown>) => {
      setPkgInstalling(true);
      setPkgInstallLog("");
      try {
        await streamPythonEnvActionApi(payload, (ev) => {
          if (ev.type === "done" && !ev.ok && ev.error) setLastError(ev.error);
          if (ev.type === "log" && ev.text) {
            setPkgInstallLog((prev) => (prev + ev.text).slice(-12_000));
          }
        });
        await refreshEnvs({ includePackages: true, refresh: true });
        await refreshStatsAndVars();
      } catch (error) {
        if (error instanceof Error) setLastError(error.message);
      } finally {
        setPkgInstalling(false);
      }
    },
    [refreshEnvs, refreshStatsAndVars, setLastError]
  );

  const formatActivePython = useCallback(
    async (code: string, filePath: string, fix = false) => {
      if (!sessionId) return null;
      return pythonFormatCodeApi({ sessionId, projectId, code, filePath, fix });
    },
    [projectId, sessionId]
  );

  const activeEnv = environments.find((e) => e.isActive) ?? environments[0] ?? null;

  return {
    kernelStats,
    variables,
    varsLoading,
    richHtmlBlocks,
    setRichHtmlBlocks,
    stdinPrompt,
    lastDurationMs,
    breakpoints,
    setBreakpoints,
    toggleBreakpoint,
    clearBreakpoints,
    debugPaused,
    environments,
    activeEnv,
    packages,
    uvInfo,
    envsLoading,
    pkgInstalling,
    pkgInstallLog,
    refreshStatsAndVars,
    refreshEnvs,
    runNativePythonStream,
    interruptKernel,
    submitStdin,
    resetLocalKernel,
    sendDebugCmd,
    switchInterpreter,
    runEnvStreamAction,
    formatActivePython,
  };
}
