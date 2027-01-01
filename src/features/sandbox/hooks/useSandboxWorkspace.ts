"use client";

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
  filesRef: React.RefObject<SandboxFileEntry[]>;
  fileContentsRef: React.RefObject<Record<string, string>>;
  userToggledOfflineRef: React.RefObject<boolean>;
  userSelectedEngineRef: React.RefObject<boolean>;
  hydrateNotebookRef: React.RefObject<((cells: SandboxNotebookCell[]) => void) | null>;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setFiles: React.Dispatch<React.SetStateAction<SandboxFileEntry[]>>;
  setFileContents: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setActivePath: React.Dispatch<React.SetStateAction<string | null>>;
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
    sessionId, projectId, dirtyPaths, filesRef, fileContentsRef, userToggledOfflineRef,
    userSelectedEngineRef, hydrateNotebookRef, setLoading, setFiles, setFileContents,
    setActivePath, setPreviewEntry, setCapabilities, setStrictOffline, setPythonEngine,
    setSnapshots, setRuns, setSqlSchema, onFilesMutated,
  } = args;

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
    [dirtyPaths, fileContentsRef, projectId, setFileContents]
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
  }, [
    filesRef, hydrateNotebookRef, loadTextFilesCache, projectId, sessionId, setActivePath,
    setCapabilities, setFiles, setLoading, setPreviewEntry, setPythonEngine, setRuns,
    setSnapshots, setSqlSchema, setStrictOffline, userSelectedEngineRef, userToggledOfflineRef,
  ]);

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
  const hydrateNotebookRef = useRef<((cells: SandboxNotebookCell[]) => void) | null>(null);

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

  const refreshAll = useSandboxWorkspaceLoader({
    sessionId, projectId, dirtyPaths, filesRef, fileContentsRef, userToggledOfflineRef,
    userSelectedEngineRef, hydrateNotebookRef, setLoading, setFiles, setFileContents,
    setActivePath, setPreviewEntry, setCapabilities, setStrictOffline, setPythonEngine,
    setSnapshots, setRuns, setSqlSchema, onFilesMutated,
  });

  const fileActions = useSandboxFileActions({
    sessionId, projectId, locale, activePath, fileContents, filesRef, fileContentsRef,
    hydrateNotebookRef, setFiles, setFileContents, setActivePath, setDirtyPaths,
    setOutputTab, setPreviewEntry, setPreviewNonce, resolveActiveSessionId,
    refreshAll, onFilesMutated,
  });

  const execActions = useSandboxExecutionActions({
    sessionId, projectId, activePath, dirtyPaths, previewEntry, capabilities, pythonEngine,
    strictOffline, filesRef, fileContentsRef, setFileContents, setRunning, setLastError,
    setPreviewEntry, setPreviewNonce, setOutputTab, setSqlQuery, setSqlResults, setSqlSchema,
    setLatestImages, setRuns, setKernelStage, setKernelStageDetail, appendLog,
    resolveActiveSessionId, saveFile: fileActions.saveFile, refreshAll,
  });

  const notebook = useSandboxNotebook({ sessionId, executeCodeSnippet: execActions.executeCodeSnippet });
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
    setPreviewNonce, running, loading, refreshAll, ...fileActions, ...execActions,
    persistNotebookCells: notebook.persistNotebookCells,
    runNotebookCell: notebook.runNotebookCell,
    addNotebookCell: notebook.addNotebookCell,
    resetKernels, clearRuns,
  };
}
