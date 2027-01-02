"use client";

import { useEventCallback } from "@/shared/useEventCallback";
import { translations } from "@/lib/i18n/translations";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearSandboxRunsApi,
  fetchSandboxSqlSchemaApi,
  listSandboxFilesApi,
  listSandboxRunsApi,
  listSandboxSnapshotsApi,
  loadSandboxNotebookApi,
} from "../api";
import type {
  SandboxCapabilitiesStatus,
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxNotebookCell,
  SandboxRunRecord,
  SandboxSnapshotItem,
  SandboxSqlSchemaTable,
  SandboxSqlTableResult,
} from "../schemas";
import { resetJsKernel } from "../runtimes/js-worker-runner";
import { resetPythonKernel, type PyodideKernelStage } from "../runtimes/pyodide-kernel";
import { subscribeSandboxChanged } from "../runtimes/sandbox-events";
import { useSandboxIdeState } from "./useSandboxIdeState";
import { useSandboxNotebook } from "./useSandboxNotebook";
import {
  useSandboxExecutionActions,
  useSandboxFileActions,
} from "./useSandboxWorkspaceActions";
import {
  DEFAULT_SANDBOX_CAPS,
  fetchSandboxTextFilesMap,
  type PythonEngineMode,
  type SandboxConsoleEntry,
  type SandboxOutputTab,
  type SandboxWorkbenchMode,
} from "./useSandboxWorkspaceHelpers";

export type { SandboxConsoleEntry, SandboxOutputTab, SandboxWorkbenchMode };

function useSandboxWorkspaceLoader(args: {
  sessionId: string | null;
  projectId?: string | null;
  dirtyPaths: Set<string>;
  onLoadError: () => void;
  filesRef: React.RefObject<SandboxFileEntry[]>;
  fileContentsRef: React.RefObject<Record<string, string>>;
  userToggledOfflineRef: React.RefObject<boolean>;
  userSelectedEngineRef: React.RefObject<boolean>;
  hydrateNotebookRef: React.RefObject<((cells: SandboxNotebookCell[], force?: boolean) => void) | null>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setFiles: React.Dispatch<React.SetStateAction<SandboxFileEntry[]>>;
  setFileContents: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setActivePath: React.Dispatch<React.SetStateAction<string | null>>;
  setOpenTabs: React.Dispatch<React.SetStateAction<string[]>>;
  setPreviewEntry: React.Dispatch<React.SetStateAction<string | null>>;
  setCapabilities: React.Dispatch<React.SetStateAction<SandboxCapabilitiesStatus>>;
  setStrictOffline: React.Dispatch<React.SetStateAction<boolean>>;
  setPythonEngine: React.Dispatch<React.SetStateAction<PythonEngineMode>>;
  setSnapshots: React.Dispatch<React.SetStateAction<SandboxSnapshotItem[]>>;
  setRuns: React.Dispatch<React.SetStateAction<SandboxRunRecord[]>>;
  setSqlSchema: React.Dispatch<React.SetStateAction<SandboxSqlSchemaTable[]>>;
  onFilesMutated?: () => void;
}) {
  const {
    sessionId, projectId, dirtyPaths, onLoadError, filesRef, fileContentsRef, userToggledOfflineRef,
    userSelectedEngineRef, hydrateNotebookRef, setLoading, setFiles, setFileContents,
    setActivePath, setOpenTabs, setPreviewEntry, setCapabilities, setStrictOffline, setPythonEngine,
    setSnapshots, setRuns, setSqlSchema, onFilesMutated,
  } = args;

  const notifyMutation = useEventCallback(() => onFilesMutated?.());
  const dirtyRef = useRef(dirtyPaths);
  dirtyRef.current = dirtyPaths;
  const generation = useRef(0);

  const loadTextFilesCache = useCallback(
    async (sid: string, entries: SandboxFileEntry[], request: number) => {
      const previous = new Map(filesRef.current.map((f) => [f.relativePath, f]));
      const changed = entries.filter((f) => {
        const old = previous.get(f.relativePath);
        return old?.id !== f.id || old.createdAt !== f.createdAt || old.size !== f.size ||
          !Object.hasOwn(fileContentsRef.current, f.relativePath);
      });
      const loaded = await fetchSandboxTextFilesMap({
        sessionId: sid, projectId, entries: changed.filter((f) => !dirtyRef.current.has(f.relativePath)),
      });
      if (request !== generation.current) return;
      const valid = new Set(entries.map((f) => f.relativePath));
      const invalid = new Set(changed.map((f) => f.relativePath));
      setFileContents((prev) => {
        const next = { ...loaded };
        for (const [path, content] of Object.entries(prev)) {
          if (dirtyRef.current.has(path) || (valid.has(path) && !invalid.has(path))) next[path] = content;
        }
        return next;
      });
    },
    [filesRef, fileContentsRef, projectId, setFileContents]
  );

  const refreshAll = useCallback(async (overrideSessionId?: string) => {
    const request = ++generation.current;
    const activeSid = overrideSessionId ?? sessionId;
    if (!activeSid) {
      setFiles([]);
      setSnapshots([]);
      setRuns([]);
      setSqlSchema([]);
      setOpenTabs([]);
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

      if (generation.current !== request) return;
      await loadTextFilesCache(activeSid, fileRes.files, request);
      if (generation.current !== request) return;
      setFiles(fileRes.files);
      filesRef.current = fileRes.files;
      setCapabilities(fileRes.capabilities);
      if (!userToggledOfflineRef.current) setStrictOffline(fileRes.capabilities.strictOffline);
      if (!userSelectedEngineRef.current) {
        const preferLocal =
          fileRes.capabilities.defaultRuntime === "local" &&
          fileRes.capabilities.localRuntimeEnabled &&
          fileRes.capabilities.localPythonAvailable;
        setPythonEngine(preferLocal ? "local" : "pyodide");
      } else if (!fileRes.capabilities.localRuntimeEnabled || !fileRes.capabilities.localPythonAvailable) {
        setPythonEngine("pyodide");
      }
      setSnapshots(snapRes.snapshots);
      setRuns(runRes.runs);
      setSqlSchema(schemaRes.tables);
      hydrateNotebookRef.current?.(nbRes.cells);

      if (fileRes.files.length > 0) {
        const validSet = new Set(fileRes.files.map((f) => f.relativePath));
        const fallbackPath =
          fileRes.files.find((f) => f.relativePath.endsWith(".py"))?.relativePath ??
          fileRes.files.find((f) => f.isText)?.relativePath ??
          fileRes.files[0].relativePath;
        setActivePath((curr) => {
          const resolved = curr && validSet.has(curr) ? curr : fallbackPath;
          setOpenTabs((prev) => {
            const kept = prev.filter((p) => validSet.has(p));
            return kept.includes(resolved) ? kept : [...kept, resolved];
          });
          return resolved;
        });
        const webCandidate = fileRes.files.find((f) => /\.(html|htm|tsx|jsx)$/i.test(f.relativePath));
        if (webCandidate) setPreviewEntry((curr) => curr || webCandidate.relativePath);
      } else {
        setActivePath(null);
        setOpenTabs([]);
      }
    } catch {
      if (request === generation.current) onLoadError();
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [
    onLoadError, filesRef, hydrateNotebookRef, loadTextFilesCache, projectId, sessionId, setActivePath,
    setCapabilities, setFiles, setLoading, setOpenTabs, setPreviewEntry, setPythonEngine,
    setRuns, setSnapshots, setSqlSchema, setStrictOffline, userSelectedEngineRef, userToggledOfflineRef,
  ]);

  const invalidateRefresh = useCallback(() => { generation.current++; }, []);
  useEffect(() => {
    void refreshAll();
    return invalidateRefresh;
  }, [invalidateRefresh, refreshAll]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeSandboxChanged((detail) => {
      if (!detail.sessionId || detail.sessionId === sessionId) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          void refreshAll();
          notifyMutation();
        }, 80);
      }
    });
    return () => { unsubscribe(); clearTimeout(timer); };
  }, [notifyMutation, refreshAll, sessionId]);

  return refreshAll;
}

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
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [dirtyPaths, setDirtyPaths] = useState<Set<string>>(() => new Set());
  const [capabilities, setCapabilities] = useState<SandboxCapabilitiesStatus>(DEFAULT_SANDBOX_CAPS);
  const [strictOffline, setStrictOffline] = useState(false);
  const [pythonEngine, setPythonEngine] = useState<PythonEngineMode>("local");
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
  const hydrateNotebookRef = useRef<((cells: SandboxNotebookCell[], force?: boolean) => void) | null>(null);

  const appendLog = useCallback(
    (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => {
      if (!text) return;
      setConsoleLogs((prev) => [
        ...prev.slice(-180),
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

  const localPythonReady =
    capabilities.localRuntimeEnabled && capabilities.localPythonAvailable && pythonEngine === "local";

  const ide = useSandboxIdeState({
    sessionId, projectId, localPythonReady, appendLog, setLastError, setLatestImages, setOutputTab, setRuns,
  });

  const reportLoadError = useCallback(() => {
    setLastError(translations[locale].sandboxLoadError);
  }, [locale]);

  const refreshAll = useSandboxWorkspaceLoader({
    onLoadError: reportLoadError,
    sessionId, projectId, dirtyPaths, filesRef, fileContentsRef, userToggledOfflineRef,
    userSelectedEngineRef, hydrateNotebookRef, setLoading, setFiles, setFileContents,
    setActivePath, setOpenTabs, setPreviewEntry, setCapabilities, setStrictOffline, setPythonEngine,
    setSnapshots, setRuns, setSqlSchema, onFilesMutated,
  });

  const fileActions = useSandboxFileActions({
    sessionId, projectId, locale, activePath, filesRef, fileContentsRef, setLastError,
    hydrateNotebookRef, setFiles, setFileContents, setActivePath, setOpenTabs, setDirtyPaths,
    setOutputTab, setPreviewEntry, setPreviewNonce, resolveActiveSessionId,
    refreshAll, onFilesMutated,
  });

  const execActions = useSandboxExecutionActions({
    sessionId, projectId, activePath, dirtyPaths, previewEntry, capabilities, pythonEngine, locale,
    strictOffline, filesRef, fileContentsRef, setFileContents, setRunning, setLastError,
    setPreviewEntry, setPreviewNonce, setOutputTab, setSqlQuery, setSqlResults, setSqlSchema,
    setLatestImages, setRuns, setKernelStage, setKernelStageDetail, appendLog,
    resolveActiveSessionId, saveFile: fileActions.saveFile, refreshAll,
    interruptNative: ide.interruptKernel, runNativePythonStream: ide.runNativePythonStream,
  });

  const notebook = useSandboxNotebook({
    sessionId, executeCodeSnippet: execActions.executeCodeSnippet,
    onSaveError: () => setLastError(translations[locale].sandboxActionError),
  });
  hydrateNotebookRef.current = notebook.hydrateNotebookCells;

  const closeTab = useCallback((tabPath: string) => {
    const next = openTabs.filter((p) => p !== tabPath);
    setOpenTabs(next);
    if (activePath === tabPath) setActivePath(next.at(-1) ?? null);
  }, [activePath, openTabs]);

  const formatActiveFile = useCallback(async (fix = false) => {
    if (!activePath || !activePath.toLowerCase().endsWith(".py")) return;
    const current = fileContentsRef.current[activePath];
    if (current === undefined) return;
    const res = await ide.formatActivePython(current, activePath, fix).catch(() => null);
    if (!res) return;
    if (res.changed && current === fileContentsRef.current[activePath]) {
      fileActions.editFileContent(activePath, res.formatted);
      appendLog("info", locale === "vi" ? `Đã định dạng ${activePath} bằng Ruff.` : `Formatted ${activePath} with Ruff.`, "python_local");
    } else if (res.message) {
      appendLog("info", res.message, "python_local");
    }
  }, [activePath, appendLog, fileActions, ide, locale]);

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
    void ide.resetLocalKernel(false);
    setKernelStage("idle");
    setKernelStageDetail("");
    appendLog("info", locale === "vi" ? "Đã khởi động lại kernel Python & JS." : "Python & JS kernels restarted.");
  }, [appendLog, ide, locale]);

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
    openTabs, closeTab, dirtyPaths, capabilities, strictOffline, setStrictOffline: toggleStrictOffline,
    pythonEngine, setPythonEngine: selectPythonEngine, localPythonReady, kernelStage, kernelStageDetail,
    snapshots, runs, notebookCells: notebook.notebookCells,
    sqlSchema, sqlQuery, setSqlQuery, sqlResults, consoleLogs, setConsoleLogs, appendLog,
    latestImages, lastError, setLastError, previewEntry, setPreviewEntry, previewNonce,
    setPreviewNonce, running, loading, refreshAll, formatActiveFile, ...fileActions, ...execActions,
    ide,
    persistNotebookCells: notebook.persistNotebookCells,
    runNotebookCell: notebook.runNotebookCell,
    addNotebookCell: notebook.addNotebookCell,
    resetKernels, clearRuns,
  };
}
