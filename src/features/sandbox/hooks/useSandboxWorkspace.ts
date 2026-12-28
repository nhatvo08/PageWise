"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applySandboxTemplateApi,
  clearSandboxRunsApi,
  createSandboxSnapshotApi,
  deleteSandboxFileApi,
  executeSandboxLocalCommandApi,
  executeSandboxSqlApi,
  fetchSandboxSqlSchemaApi,
  listSandboxFilesApi,
  listSandboxRunsApi,
  listSandboxSnapshotsApi,
  loadSandboxNotebookApi,
  readSandboxFileApi,
  renameSandboxFileApi,
  restoreSandboxSnapshotApi,
  saveSandboxNotebookApi,
  writeSandboxFileApi,
} from "../api";
import type {
  SandboxCapabilitiesStatus,
  SandboxCellKind,
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxNotebookCell,
  SandboxRunRecord,
  SandboxSnapshotItem,
  SandboxSqlSchemaTable,
  SandboxSqlTableResult,
  SandboxTemplateId,
} from "../schemas";
import { resetJsKernel } from "../runtimes/js-worker-runner";
import { resetPythonKernel } from "../runtimes/pyodide-kernel";
import { dispatchSandboxChanged, subscribeSandboxChanged } from "../runtimes/sandbox-events";
import {
  detectRuntimeForPath,
  runJsWorkspaceSnippet,
  runPythonWorkspaceSnippet,
} from "./useSandboxWorkspaceHelpers";

export type SandboxWorkbenchMode = "ide" | "notebook";
export type SandboxOutputTab = "console" | "preview" | "charts" | "sql" | "terminal" | "history";

export interface SandboxConsoleEntry {
  id: string;
  level: "stdout" | "stderr" | "info" | "preview";
  text: string;
  runtime?: string;
  ts: number;
}

const DEFAULT_CAPS: SandboxCapabilitiesStatus = {
  localRuntimeAllowedByEnv: true,
  localRuntimeEnabled: false,
  localAllowNetwork: false,
  localTimeoutSec: 30,
  strictOffline: false,
  defaultRuntime: "browser",
  autoOpenOnRun: true,
};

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
  const [capabilities, setCapabilities] = useState<SandboxCapabilitiesStatus>(DEFAULT_CAPS);
  const [strictOffline, setStrictOffline] = useState(false);
  const [snapshots, setSnapshots] = useState<SandboxSnapshotItem[]>([]);
  const [runs, setRuns] = useState<SandboxRunRecord[]>([]);
  const [notebookCells, setNotebookCells] = useState<SandboxNotebookCell[]>([]);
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
  const saveNotebookTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notebookExecCounterRef = useRef(0);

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
      const textEntries = entries.filter((e) => e.isText && e.size <= 350_000).slice(0, 24);
      const loaded: Record<string, string> = {};
      await Promise.all(
        textEntries.map(async (f) => {
          try {
            const res = await readSandboxFileApi({ sessionId: sid, projectId, path: f.relativePath });
            loaded[f.relativePath] = res.content;
          } catch {
            // ignore
          }
        })
      );
      setFileContents((prev) => {
        const next = { ...prev };
        for (const [k, v] of Object.entries(loaded)) {
          if (!dirtyPaths.has(k)) next[k] = v;
        }
        return next;
      });
    },
    [dirtyPaths, projectId]
  );

  const refreshAll = useCallback(async () => {
    if (!sessionId) {
      setFiles([]);
      setSnapshots([]);
      setRuns([]);
      setSqlSchema([]);
      return;
    }
    setLoading(true);
    try {
      const [fileRes, snapRes, runRes, nbRes, schemaRes] = await Promise.all([
        listSandboxFilesApi(sessionId, projectId),
        listSandboxSnapshotsApi(sessionId).catch(() => ({ snapshots: [] })),
        listSandboxRunsApi(sessionId).catch(() => ({ runs: [] })),
        loadSandboxNotebookApi(sessionId).catch(() => ({ cells: [] })),
        fetchSandboxSqlSchemaApi(sessionId, projectId).catch(() => ({ tables: [] })),
      ]);

      setFiles(fileRes.files);
      setCapabilities(fileRes.capabilities);
      setStrictOffline((prev) => prev || fileRes.capabilities.strictOffline);
      setSnapshots(snapRes.snapshots);
      setRuns(runRes.runs);
      setSqlSchema(schemaRes.tables);
      if (nbRes.cells.length > 0) {
        setNotebookCells(nbRes.cells);
      } else {
        setNotebookCells((prev) =>
          prev.length > 0
            ? prev
            : [{ id: "cell_init_1", kind: "python", source: "# PageWise Interactive Notebook\nprint('Ready!')" }]
        );
      }

      if (fileRes.files.length > 0) {
        await loadTextFilesCache(sessionId, fileRes.files);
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
      await refreshAll();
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
      await refreshAll();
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
      setFiles(res.files);
      setActivePath(res.defaultEntry);
      setOutputTab(res.defaultOutputTab);
      if (res.defaultOutputTab === "preview") { setPreviewEntry(res.defaultEntry); setPreviewNonce((n) => n + 1); }
      setNotebookCells(res.notebookCells);
      onFilesMutated?.();
      await refreshAll();
    },
    [locale, onFilesMutated, projectId, refreshAll, resolveActiveSessionId]
  );

  const createSnapshot = useCallback(async (label?: string) => {
    const sid = await resolveActiveSessionId();
    if (!sid) return;
    await createSandboxSnapshotApi({ sessionId: sid, projectId, label });
    await refreshAll();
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
          await refreshAll();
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
          const res = await runPythonWorkspaceSnippet({
            sessionId: sid, projectId, code: opts.code, entryFile: opts.entryFile, files, strictOffline,
            onLog: appendLog, onError: setLastError,
            onImages: (imgs) => { setLatestImages(imgs); setOutputTab("charts"); },
            onRunsUpdated: setRuns,
          });
          if (res.images.length === 0) setOutputTab("console");
          return res;
        }
        setOutputTab("console");
        return await runJsWorkspaceSnippet({
          sessionId: sid, projectId, code: opts.code, entryFile: opts.entryFile, fileContents,
          onLog: appendLog, onError: setLastError, onRunsUpdated: setRuns,
        });
      } finally {
        setRunning(false);
      }
    },
    [activePath, appendLog, dirtyPaths, fileContents, files, previewEntry, projectId, refreshAll, resolveActiveSessionId, saveFile, strictOffline]
  );

  const runActiveFile = useCallback(async () => {
    if (!activePath) return;
    if (dirtyPaths.has(activePath)) await saveFile(activePath);
    const content = fileContents[activePath] ?? "";
    const kind = detectRuntimeForPath(activePath);
    if (kind === "sql") setSqlQuery(content);
    await executeCodeSnippet({ kind: kind === "js" ? "typescript" : kind, code: content, entryFile: activePath });
  }, [activePath, dirtyPaths, executeCodeSnippet, fileContents, saveFile]);

  const runLocalCommand = useCallback(
    async (command: string) => {
      const sid = await resolveActiveSessionId();
      if (!sid || !command.trim()) return null;
      setRunning(true);
      setLastError(null);
      try {
        const res = await executeSandboxLocalCommandApi({ sessionId: sid, projectId, command });
        appendLog("info", `$ ${command}`, "local");
        if (res.stdout) appendLog("stdout", res.stdout, "local");
        if (res.stderr) {
          appendLog("stderr", res.stderr, "local");
          setLastError(res.stderr);
        }
        if (res.syncedFiles.length > 0) dispatchSandboxChanged({ sessionId: sid, reason: "local-sync" });
        else await listSandboxRunsApi(sid).then((r) => setRuns(r.runs)).catch(() => {});
        return res;
      } finally {
        setRunning(false);
      }
    },
    [appendLog, projectId, resolveActiveSessionId]
  );

  const persistNotebookCells = useCallback(
    (nextCells: SandboxNotebookCell[]) => {
      setNotebookCells(nextCells);
      if (!sessionId) return;
      if (saveNotebookTimerRef.current) clearTimeout(saveNotebookTimerRef.current);
      saveNotebookTimerRef.current = setTimeout(() => {
        void saveSandboxNotebookApi(sessionId, nextCells).catch(() => {});
      }, 500);
    },
    [sessionId]
  );

  const runNotebookCell = useCallback(
    async (cellId: string) => {
      const cell = notebookCells.find((c) => c.id === cellId);
      if (!cell || cell.kind === "markdown") return;
      const res = await executeCodeSnippet({ kind: cell.kind, code: cell.source, entryFile: `notebook:${cell.id}` });
      if (!res) return;
      const count = ++notebookExecCounterRef.current;
      persistNotebookCells(
        notebookCells.map((c) => (c.id === cellId ? { ...c, executionCount: count, lastOutcome: res.outcome, ...res } : c))
      );
    },
    [executeCodeSnippet, notebookCells, persistNotebookCells]
  );

  const addNotebookCell = useCallback(
    (kind: SandboxCellKind) => {
      const id = `cell_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const defaults: Record<SandboxCellKind, string> = {
        python: "print('Hello from Python cell')",
        javascript: "console.log('Hello from JS cell')",
        typescript: "const total: number = 21 * 2;\nconsole.log('Answer:', total);",
        sql: "SELECT name FROM sqlite_master WHERE type='table';",
        markdown: "### Notes\nDescribe your experiment here.",
      };
      persistNotebookCells([...notebookCells, { id, kind, source: defaults[kind] }]);
    },
    [notebookCells, persistNotebookCells]
  );

  const resetKernels = useCallback(() => {
    resetPythonKernel();
    resetJsKernel();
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
    dirtyPaths, capabilities, strictOffline, setStrictOffline, snapshots, runs, notebookCells,
    sqlSchema, sqlQuery, setSqlQuery, sqlResults, consoleLogs, setConsoleLogs, appendLog,
    latestImages, lastError, setLastError, previewEntry, setPreviewEntry, previewNonce,
    setPreviewNonce, running, loading, refreshAll, selectFile, editFileContent, saveFile,
    createFile, renameFile, deleteFile, applyTemplate, createSnapshot, restoreSnapshot,
    executeCodeSnippet, runActiveFile, runLocalCommand, persistNotebookCells, runNotebookCell,
    addNotebookCell, resetKernels, clearRuns,
  };
}
