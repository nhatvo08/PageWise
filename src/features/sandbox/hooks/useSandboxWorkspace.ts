"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applySandboxTemplateApi,
  clearSandboxRunsApi,
  createSandboxSnapshotApi,
  deleteSandboxFileApi,
  executeSandboxSqlApi,
  fetchSandboxSqlSchemaApi,
  listSandboxFilesApi,
  listSandboxRunsApi,
  listSandboxSnapshotsApi,
  loadSandboxNotebookApi,
  readSandboxFileApi,
  renameSandboxFileApi,
  restoreSandboxSnapshotApi,
  writeSandboxFileApi,
} from "../api";
import type {
  SandboxCapabilitiesStatus,
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxRunRecord,
  SandboxSnapshotItem,
  SandboxSqlSchemaTable,
  SandboxSqlTableResult,
  SandboxTemplateId,
} from "../schemas";
import { resetJsKernel } from "../runtimes/js-worker-runner";
import { resetPythonKernel, type PyodideKernelStage } from "../runtimes/pyodide-kernel";
import { subscribeSandboxChanged } from "../runtimes/sandbox-events";
import { getSandboxTemplate } from "../templates";
import { useSandboxNotebook } from "./useSandboxNotebook";
import {
  DEFAULT_SANDBOX_CAPS,
  detectRuntimeForPath,
  fetchSandboxTextFilesMap,
  runJsWorkspaceSnippet,
  runLocalWorkspaceCommand,
  runPythonWorkspaceSnippet,
  type PythonEngineMode,
  type SandboxConsoleEntry,
  type SandboxOutputTab,
  type SandboxWorkbenchMode,
} from "./useSandboxWorkspaceHelpers";

export type { SandboxConsoleEntry, SandboxOutputTab, SandboxWorkbenchMode };

export function useSandboxWorkspace(args: {
  sessionId: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  ensureSession?: () => Promise<string | null | undefined>;
  onFilesMutated?: () => void;
}) {
  const { sessionId, projectId, locale, ensureSession, onFilesMutated } = args;

  const [mode, setMode] = useState<SandboxWorkbenchMode>("ide");
  const [outputTab, setOutputTab] = useState<SandboxOutputTab>("console");
  const [files, setFiles] = useState<SandboxFileEntry[]>([]);
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [activePath, setActivePath] = useState<string | null>(null);
  const [dirtyPaths, setDirtyPaths] = useState<Set<string>>(() => new Set());
  const [capabilities, setCapabilities] = useState<SandboxCapabilitiesStatus>(DEFAULT_SANDBOX_CAPS);
  const [strictOffline, setStrictOffline] = useState(false);
  const [pythonEngine, setPythonEngine] = useState<PythonEngineMode>("pyodide");
  const [kernelStage, setKernelStage] = useState<PyodideKernelStage>("idle");
  const [kernelStageDetail, setKernelStageDetail] = useState<string>("");
  const userToggledOfflineRef = useRef(false);
  const userSelectedEngineRef = useRef(false);
  const filesRef = useRef<SandboxFileEntry[]>([]);
  const fileContentsRef = useRef<Record<string, string>>({});
  filesRef.current = files;
  fileContentsRef.current = fileContents;
  const [snapshots, setSnapshots] = useState<SandboxSnapshotItem[]>([]);
  const [runs, setRuns] = useState<SandboxRunRecord[]>([]);
  const [sqlSchema, setSqlSchema] = useState<SandboxSqlSchemaTable[]>([]);
  const [sqlQuery, setSqlQuery] = useState("SELECT name FROM sqlite_master WHERE type='table';");
  const [sqlResults, setSqlResults] = useState<SandboxSqlTableResult[]>([]);
  const [consoleLogs, setConsoleLogs] = useState<SandboxConsoleEntry[]>([]);
  const [latestImages, setLatestImages] = useState<SandboxImageOutput[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const [previewEntry, setPreviewEntry] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const hydrateNotebookRef = useRef<((cells: import("../schemas").SandboxNotebookCell[]) => void) | null>(null);

  const appendLog = useCallback(
    (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => {
      if (!text) return;
      setConsoleLogs((prev) => [
        ...prev.slice(-120),
        { id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, level, text, runtime, ts: Date.now() },
      ]);
    },
    []
  );

  const resolveActiveSessionId = useCallback(async (): Promise<string | null> => {
    if (sessionId) return sessionId;
    if (!ensureSession) return null;
    return (await ensureSession()) || null;
  }, [ensureSession, sessionId]);

  const loadTextFilesCache = useCallback(
    async (sid: string, entries: SandboxFileEntry[]) => {
      const loaded = await fetchSandboxTextFilesMap({ sessionId: sid, projectId, entries });
      setFileContents((prev) => {
        const next = { ...prev };
        for (const [k, v] of Object.entries(loaded)) {
          if (!dirtyPaths.has(k)) next[k] = v;
        }
        fileContentsRef.current = next;
        return next;
      });
    },
    [dirtyPaths, projectId]
  );

  const refreshAll = useCallback(async (overrideSessionId?: string) => {
    const activeSid = overrideSessionId ?? sessionId;
    if (!activeSid) {
      setFiles([]);
      setSnapshots([]);
      setRuns([]);
      setSqlSchema([]);
      return;
    }
    setLoading(true);
    try {
      const [fileRes, snapRes, runRes, nbRes, schemaRes] = await Promise.all([
        listSandboxFilesApi(activeSid, projectId),
        listSandboxSnapshotsApi(activeSid).catch(() => ({ snapshots: [] })),
        listSandboxRunsApi(activeSid).catch(() => ({ runs: [] })),
        loadSandboxNotebookApi(activeSid).catch(() => ({ cells: [] })),
        fetchSandboxSqlSchemaApi(activeSid, projectId).catch(() => ({ tables: [] })),
      ]);

      setFiles(fileRes.files);
      filesRef.current = fileRes.files;
      setCapabilities(fileRes.capabilities);
      if (!userToggledOfflineRef.current) {
        setStrictOffline(fileRes.capabilities.strictOffline);
      }
      if (!userSelectedEngineRef.current) {
        const preferLocal =
          fileRes.capabilities.defaultRuntime === "local" &&
          fileRes.capabilities.localRuntimeEnabled &&
          fileRes.capabilities.localPythonAvailable;
        setPythonEngine(preferLocal ? "local" : "pyodide");
      } else if (
        !fileRes.capabilities.localRuntimeEnabled ||
        !fileRes.capabilities.localPythonAvailable
      ) {
        setPythonEngine("pyodide");
      }
      setSnapshots(snapRes.snapshots);
      setRuns(runRes.runs);
      setSqlSchema(schemaRes.tables);
      hydrateNotebookRef.current?.(nbRes.cells);

      if (fileRes.files.length > 0) {
        await loadTextFilesCache(activeSid, fileRes.files);
        setActivePath((curr) =>
          curr && fileRes.files.some((f) => f.relativePath === curr)
            ? curr
            : (fileRes.files.find((f) => f.isText)?.relativePath ?? fileRes.files[0].relativePath)
        );
        const webCandidate = fileRes.files.find((f) => /\.(html|htm|tsx|jsx)$/i.test(f.relativePath));
        if (webCandidate) setPreviewEntry((curr) => curr || webCandidate.relativePath);
      } else {
        setActivePath(null);
      }
    } finally {
      setLoading(false);
    }
  }, [loadTextFilesCache, projectId, sessionId]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    return subscribeSandboxChanged((detail) => {
      if (!detail.sessionId || detail.sessionId === sessionId) {
        void refreshAll();
        onFilesMutated?.();
      }
    });
  }, [onFilesMutated, refreshAll, sessionId]);

  const selectFile = useCallback(
    async (relPath: string) => {
      setActivePath(relPath);
      if (!sessionId || Object.prototype.hasOwnProperty.call(fileContents, relPath)) return;
      try {
        const res = await readSandboxFileApi({ sessionId, projectId, path: relPath });
        setFileContents((prev) => ({ ...prev, [relPath]: res.content }));
      } catch {
        // binary or unreadable
      }
    },
    [fileContents, projectId, sessionId]
  );

  const editFileContent = useCallback((relPath: string, nextContent: string) => {
    setFileContents((prev) => ({ ...prev, [relPath]: nextContent }));
    setDirtyPaths((prev) => new Set(prev).add(relPath));
  }, []);

  const saveFile = useCallback(
    async (relPath: string, contentOverride?: string) => {
      const sid = await resolveActiveSessionId();
      if (!sid) return false;
      await writeSandboxFileApi({
        sessionId: sid,
        projectId,
        path: relPath,
        content: contentOverride ?? fileContents[relPath] ?? "",
      });
      setDirtyPaths((prev) => {
        const next = new Set(prev);
        next.delete(relPath);
        return next;
      });
      setPreviewNonce((n) => n + 1);
      onFilesMutated?.();
      await refreshAll(sid);
      return true;
    },
    [fileContents, onFilesMutated, projectId, refreshAll, resolveActiveSessionId]
  );

  const createFile = useCallback(
    async (relPath: string, initialContent = "") => {
      const sid = await resolveActiveSessionId();
      if (!sid) return;
      const res = await writeSandboxFileApi({ sessionId: sid, projectId, path: relPath, content: initialContent });
      setFileContents((prev) => ({ ...prev, [res.file.relativePath]: initialContent }));
      setActivePath(res.file.relativePath);
      if (/\.(html|htm|tsx|jsx|svg)$/i.test(res.file.relativePath)) setPreviewEntry(res.file.relativePath);
      onFilesMutated?.();
      await refreshAll(sid);
    },
    [onFilesMutated, projectId, refreshAll, resolveActiveSessionId]
  );

  const renameFile = useCallback(
    async (oldPath: string, newPath: string) => {
      if (!sessionId) return;
      const res = await renameSandboxFileApi({ sessionId, projectId, oldPath, newPath });
      setFileContents((prev) => {
        const next = { ...prev };
        if (oldPath in next) { next[res.file.relativePath] = next[oldPath]; delete next[oldPath]; }
        return next;
      });
      if (activePath === oldPath) setActivePath(res.file.relativePath);
      onFilesMutated?.();
      await refreshAll();
    },
    [activePath, onFilesMutated, projectId, refreshAll, sessionId]
  );

  const deleteFile = useCallback(
    async (relPath: string) => {
      if (!sessionId) return;
      await deleteSandboxFileApi({ sessionId, projectId, path: relPath, createSnapshot: true });
      setFileContents((prev) => { const next = { ...prev }; delete next[relPath]; return next; });
      if (activePath === relPath) setActivePath(null);
      onFilesMutated?.();
      await refreshAll();
    },
    [activePath, onFilesMutated, projectId, refreshAll, sessionId]
  );

  const applyTemplate = useCallback(
    async (templateId: SandboxTemplateId) => {
      const sid = await resolveActiveSessionId();
      if (!sid) return;
      const res = await applySandboxTemplateApi({ sessionId: sid, projectId, templateId, locale });
      const tpl = getSandboxTemplate(templateId);
      const seededContents: Record<string, string> = {};
      for (const f of tpl.files) seededContents[f.path] = f.content;
      fileContentsRef.current = { ...fileContentsRef.current, ...seededContents };
      setFileContents((prev) => ({ ...prev, ...seededContents }));
      filesRef.current = res.files;
      setFiles(res.files);
      setActivePath(res.defaultEntry);
      setOutputTab(res.defaultOutputTab);
      if (res.defaultOutputTab === "preview") { setPreviewEntry(res.defaultEntry); setPreviewNonce((n) => n + 1); }
      hydrateNotebookRef.current?.(res.notebookCells);
      onFilesMutated?.();
      await refreshAll(sid);
    },
    [locale, onFilesMutated, projectId, refreshAll, resolveActiveSessionId]
  );

  const createSnapshot = useCallback(async (label?: string) => {
    const sid = await resolveActiveSessionId();
    if (!sid) return;
    await createSandboxSnapshotApi({ sessionId: sid, projectId, label });
    await refreshAll(sid);
  }, [projectId, refreshAll, resolveActiveSessionId]);

  const restoreSnapshot = useCallback(async (snapshotId: string) => {
    if (!sessionId) return;
    await restoreSandboxSnapshotApi({ sessionId, projectId, snapshotId });
    setDirtyPaths(new Set());
    setFileContents({});
    onFilesMutated?.();
    await refreshAll();
  }, [onFilesMutated, projectId, refreshAll, sessionId]);

  const executeCodeSnippet = useCallback(
    async (opts: { kind: "python" | "javascript" | "typescript" | "sql" | "web"; code: string; entryFile?: string }) => {
      const sid = await resolveActiveSessionId();
      if (!sid) return null;
      setRunning(true);
      setLastError(null);
      try {
        if (opts.kind === "web") {
          const entry = opts.entryFile || activePath || previewEntry;
          if (entry) {
            if (dirtyPaths.has(entry)) await saveFile(entry);
            setPreviewEntry(entry);
            setPreviewNonce((n) => n + 1);
            setOutputTab("preview");
          }
          return { outcome: "ok" as const, stdout: "", stderr: "", images: [], tables: [], durationMs: 0 };
        }
        if (opts.kind === "sql") {
          const res = await executeSandboxSqlApi({ sessionId: sid, projectId, sql: opts.code });
          setSqlResults(res.tables);
          setSqlSchema(res.schema);
          setOutputTab("sql");
          if (res.ok) appendLog("info", `SQL OK (${res.durationMs}ms · ${res.tables.length} result set)`, "sql");
          else {
            setLastError(res.error || "SQL Error");
            appendLog("stderr", res.error || "SQL Error", "sql");
          }
          await refreshAll(sid);
          return {
            outcome: (res.ok ? "ok" : "error") as "ok" | "error",
            stdout: res.ok ? `${res.tables.length} result set(s)` : "",
            stderr: res.error ?? "",
            images: [] as SandboxImageOutput[],
            tables: res.tables,
            durationMs: res.durationMs,
          };
        }
        if (opts.kind === "python") {
          const effectiveEngine: PythonEngineMode =
            pythonEngine === "local" &&
            capabilities.localRuntimeEnabled &&
            capabilities.localPythonAvailable
              ? "local"
              : "pyodide";
          const res = await runPythonWorkspaceSnippet({
            sessionId: sid,
            projectId,
            code: opts.code,
            entryFile: opts.entryFile,
            files: filesRef.current,
            fileContents: fileContentsRef.current,
            strictOffline,
            engine: effectiveEngine,
            onLog: appendLog,
            onError: setLastError,
            onImages: (imgs) => { setLatestImages(imgs); setOutputTab("charts"); },
            onRunsUpdated: setRuns,
            onKernelStatus: (stage, detail) => {
              setKernelStage(stage);
              setKernelStageDetail(detail ?? "");
            },
          });
          if (res.images.length === 0) setOutputTab("console");
          return res;
        }
        setOutputTab("console");
        return await runJsWorkspaceSnippet({
          sessionId: sid, projectId, code: opts.code, entryFile: opts.entryFile, fileContents: fileContentsRef.current,
          onLog: appendLog, onError: setLastError, onRunsUpdated: setRuns,
        });
      } finally {
        setRunning(false);
      }
    },
    [activePath, appendLog, capabilities.localPythonAvailable, capabilities.localRuntimeEnabled, dirtyPaths, previewEntry, projectId, pythonEngine, refreshAll, resolveActiveSessionId, saveFile, strictOffline]
  );

  const runActiveFile = useCallback(async () => {
    if (!activePath) return;
    if (dirtyPaths.has(activePath)) await saveFile(activePath);
    let content = fileContentsRef.current[activePath];
    if (content === undefined && sessionId) {
      try {
        const loaded = await readSandboxFileApi({ sessionId, projectId, path: activePath });
        content = loaded.content;
        fileContentsRef.current = { ...fileContentsRef.current, [activePath]: content };
        setFileContents((prev) => ({ ...prev, [activePath]: content! }));
      } catch {
        content = "";
      }
    }
    const finalCode = content ?? "";
    const kind = detectRuntimeForPath(activePath);
    if (kind === "sql") setSqlQuery(finalCode);
    await executeCodeSnippet({ kind: kind === "js" ? "typescript" : kind, code: finalCode, entryFile: activePath });
  }, [activePath, dirtyPaths, executeCodeSnippet, projectId, saveFile, sessionId]);

  const runLocalCommand = useCallback(
    async (command: string) => {
      const sid = await resolveActiveSessionId();
      if (!sid || !command.trim()) return null;
      setRunning(true);
      setLastError(null);
      try {
        return await runLocalWorkspaceCommand({
          sessionId: sid, projectId, command, onLog: appendLog, onError: setLastError, onRunsUpdated: setRuns,
        });
      } finally {
        setRunning(false);
      }
    },
    [appendLog, projectId, resolveActiveSessionId]
  );

  const notebook = useSandboxNotebook({ sessionId, executeCodeSnippet });
  hydrateNotebookRef.current = notebook.hydrateNotebookCells;

  const toggleStrictOffline = useCallback((updater: boolean | ((prev: boolean) => boolean)) => {
    userToggledOfflineRef.current = true;
    setStrictOffline(updater);
  }, []);

  const selectPythonEngine = useCallback((next: PythonEngineMode) => {
    userSelectedEngineRef.current = true;
    setPythonEngine(next);
  }, []);

  const resetKernels = useCallback(() => {
    resetPythonKernel();
    resetJsKernel();
    setKernelStage("idle");
    setKernelStageDetail("");
    appendLog("info", locale === "vi" ? "Đã khởi động lại kernel Python & JS." : "Python & JS kernels restarted.");
  }, [appendLog, locale]);

  const clearRuns = useCallback(async () => {
    if (!sessionId) return;
    await clearSandboxRunsApi(sessionId);
    setRuns([]);
  }, [sessionId]);

  const activeContent = useMemo(
    () => (activePath ? fileContents[activePath] ?? "" : ""),
    [activePath, fileContents]
  );

  return {
    mode, setMode, outputTab, setOutputTab, files, fileContents, activePath, activeContent,
    dirtyPaths, capabilities, strictOffline, setStrictOffline: toggleStrictOffline,
    pythonEngine, setPythonEngine: selectPythonEngine, kernelStage, kernelStageDetail,
    snapshots, runs, notebookCells: notebook.notebookCells,
    sqlSchema, sqlQuery, setSqlQuery, sqlResults, consoleLogs, setConsoleLogs, appendLog,
    latestImages, lastError, setLastError, previewEntry, setPreviewEntry, previewNonce,
    setPreviewNonce, running, loading, refreshAll, selectFile, editFileContent, saveFile,
    createFile, renameFile, deleteFile, applyTemplate, createSnapshot, restoreSnapshot,
    executeCodeSnippet, runActiveFile, runLocalCommand,
    persistNotebookCells: notebook.persistNotebookCells,
    runNotebookCell: notebook.runNotebookCell,
    addNotebookCell: notebook.addNotebookCell,
    resetKernels, clearRuns,
  };
}
