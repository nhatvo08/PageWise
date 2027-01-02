"use client";

import { translations } from "@/lib/i18n/translations";
import { useCallback, useRef, useState } from "react";
import {
  applySandboxTemplateApi,
  createSandboxSnapshotApi,
  deleteSandboxFileApi,
  executeSandboxSqlApi,
  listSandboxRunsApi,
  readSandboxFileApi,
  renameSandboxFileApi,
  restoreSandboxSnapshotApi,
  writeSandboxFileApi,
} from "../api";
import type {
  SandboxCapabilitiesStatus,
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxNotebookCell,
  SandboxRunRecord,
  SandboxSqlSchemaTable,
  SandboxSqlTableResult,
  SandboxTemplateId,
} from "../schemas";
import { resetPythonKernel, type PyodideKernelStage } from "../runtimes/pyodide-kernel";
import { resetJsKernel } from "../runtimes/js-worker-runner";
import { getSandboxTemplate } from "../templates";
import {
  detectRuntimeForPath,
  runJsWorkspaceSnippet,
  runLocalWorkspaceCommand,
  runPythonWorkspaceSnippet,
  type PythonEngineMode,
  type SandboxConsoleEntry,
  type SandboxOutputTab,
} from "./useSandboxWorkspaceHelpers";

export function useSandboxFileActions(args: {
  sessionId: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  activePath: string | null;
  setLastError: (message: string | null) => void;
  filesRef: React.RefObject<SandboxFileEntry[]>;
  fileContentsRef: React.RefObject<Record<string, string>>;
  hydrateNotebookRef: React.RefObject<((cells: SandboxNotebookCell[], force?: boolean) => void) | null>;
  setFiles: React.Dispatch<React.SetStateAction<SandboxFileEntry[]>>;
  setFileContents: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setActivePath: React.Dispatch<React.SetStateAction<string | null>>;
  setOpenTabs: React.Dispatch<React.SetStateAction<string[]>>;
  setDirtyPaths: React.Dispatch<React.SetStateAction<Set<string>>>;
  setOutputTab: React.Dispatch<React.SetStateAction<SandboxOutputTab>>;
  setPreviewEntry: React.Dispatch<React.SetStateAction<string | null>>;
  setPreviewNonce: React.Dispatch<React.SetStateAction<number>>;
  resolveActiveSessionId: () => Promise<string | null>;
  refreshAll: (overrideSessionId?: string) => Promise<void>;
  onFilesMutated?: () => void;
}) {
  const {
    sessionId, projectId, locale, activePath, setLastError, filesRef, fileContentsRef,
    hydrateNotebookRef, setFiles, setFileContents, setActivePath, setOpenTabs, setDirtyPaths,
    setOutputTab, setPreviewEntry, setPreviewNonce, resolveActiveSessionId,
    refreshAll, onFilesMutated,
  } = args;

  const t = translations[locale];
  const writes = useRef(new Map<string, Promise<boolean>>());
  const selectFile = useCallback(
    async (relPath: string) => {
      setActivePath(relPath);
      setOpenTabs((prev) => (prev.includes(relPath) ? prev : [...prev, relPath]));
      if (!sessionId || Object.hasOwn(fileContentsRef.current, relPath) || !filesRef.current.find((f) => f.relativePath === relPath)?.isText) return;
      try {
        const res = await readSandboxFileApi({ sessionId, projectId, path: relPath });
        if (res.truncated) return;
        setFileContents((prev) => Object.hasOwn(prev, relPath) ? prev : { ...prev, [relPath]: res.content });
      } catch {
        // binary or unreadable
      }
    },
    [fileContentsRef, filesRef, projectId, sessionId, setActivePath, setFileContents, setOpenTabs]
  );

  const editFileContent = useCallback(
    (relPath: string, nextContent: string) => {
      fileContentsRef.current = { ...fileContentsRef.current, [relPath]: nextContent };
      setFileContents((prev) => ({ ...prev, [relPath]: nextContent }));
      setDirtyPaths((prev) => prev.has(relPath) ? prev : new Set(prev).add(relPath));
    },
    [fileContentsRef, setDirtyPaths, setFileContents]
  );

  const saveFile = useCallback(
    async (relPath: string, contentOverride?: string) => {
      const content = contentOverride ?? fileContentsRef.current[relPath];
      if (content === undefined) return false;
      const pending = writes.current.get(relPath);
      const save = async () => {
        try {
          if (pending) await pending;
          const sid = await resolveActiveSessionId();
          if (!sid) return false;
          const { file } = await writeSandboxFileApi({ sessionId: sid, projectId, path: relPath, content });
          setFiles((prev) => [...prev.filter((item) => item.relativePath !== relPath), file]);
          if (fileContentsRef.current[relPath] === content) {
            setDirtyPaths((prev) => {
              const next = new Set(prev);
              next.delete(relPath);
              return next;
            });
          }
          setPreviewNonce((n) => n + 1);
          onFilesMutated?.();
          return true;
        } catch {
          setLastError(t.sandboxActionError);
          return false;
        }
      };
      const task = save();
      writes.current.set(relPath, task);
      const ok = await task;
      if (writes.current.get(relPath) === task) writes.current.delete(relPath);
      return ok;
    },
    [fileContentsRef, onFilesMutated, projectId, resolveActiveSessionId, setDirtyPaths, setFiles, setLastError, setPreviewNonce, t]
  );

  const createFile = useCallback(
    async (relPath: string, initialContent = "") => {
      const sid = await resolveActiveSessionId();
      if (!sid) return;
      if (filesRef.current.some((f) => f.relativePath === relPath)) {
        setLastError(t.sandboxFileExists);
        return;
      }
      const res = await writeSandboxFileApi({ sessionId: sid, projectId, path: relPath, content: initialContent });
      setFileContents((prev) => ({ ...prev, [res.file.relativePath]: initialContent }));
      setActivePath(res.file.relativePath);
      setOpenTabs((prev) => (prev.includes(res.file.relativePath) ? prev : [...prev, res.file.relativePath]));
      if (/\.(html|htm|tsx|jsx|svg)$/i.test(res.file.relativePath)) setPreviewEntry(res.file.relativePath);
      onFilesMutated?.();
      await refreshAll(sid);
    },
    [filesRef, setLastError, t, onFilesMutated, projectId, refreshAll, resolveActiveSessionId, setActivePath, setFileContents, setOpenTabs, setPreviewEntry]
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
      setDirtyPaths((prev) => {
        if (!prev.has(oldPath)) return prev;
        const next = new Set(prev);
        next.delete(oldPath);
        return next.add(res.file.relativePath);
      });
      setPreviewEntry((prev) => prev === oldPath ? res.file.relativePath : prev);
      setOpenTabs((prev) => prev.map((p) => (p === oldPath ? res.file.relativePath : p)));
      if (activePath === oldPath) setActivePath(res.file.relativePath);
      onFilesMutated?.();
      await refreshAll();
    },
    [activePath, setDirtyPaths, setPreviewEntry, onFilesMutated, projectId, refreshAll, sessionId, setActivePath, setFileContents, setOpenTabs]
  );

  const deleteFile = useCallback(
    async (relPath: string) => {
      if (!sessionId) return;
      await deleteSandboxFileApi({ sessionId, projectId, path: relPath, createSnapshot: true });
      setFileContents((prev) => { const next = { ...prev }; delete next[relPath]; return next; });
      setDirtyPaths((prev) => { const next = new Set(prev); next.delete(relPath); return next; });
      setOpenTabs((prev) => prev.filter((p) => p !== relPath));
      if (activePath === relPath) setActivePath(null);
      onFilesMutated?.();
      await refreshAll();
    },
    [activePath, setDirtyPaths, onFilesMutated, projectId, refreshAll, sessionId, setActivePath, setFileContents, setOpenTabs]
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
      setDirtyPaths((prev) => new Set([...prev].filter((p) => !Object.hasOwn(seededContents, p))));
      setActivePath(res.defaultEntry);
      setOpenTabs((prev) => prev.includes(res.defaultEntry) ? prev : [...prev, res.defaultEntry]);
      setOutputTab(res.defaultOutputTab);
      if (res.defaultOutputTab === "preview") { setPreviewEntry(res.defaultEntry); setPreviewNonce((n) => n + 1); }
      hydrateNotebookRef.current?.(res.notebookCells, true);
      onFilesMutated?.();
      await refreshAll(sid);
    },
    [
      setDirtyPaths, setOpenTabs, fileContentsRef, filesRef, hydrateNotebookRef, locale, onFilesMutated, projectId,
      refreshAll, resolveActiveSessionId, setActivePath, setFileContents, setFiles,
      setOutputTab, setPreviewEntry, setPreviewNonce,
    ]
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
  }, [onFilesMutated, projectId, refreshAll, sessionId, setDirtyPaths, setFileContents]);

  return {
    selectFile, editFileContent, saveFile, createFile, renameFile,
    deleteFile, applyTemplate, createSnapshot, restoreSnapshot,
  };
}

export function useSandboxExecutionActions(args: {
  locale: "vi" | "en";
  sessionId: string | null;
  projectId?: string | null;
  activePath: string | null;
  dirtyPaths: Set<string>;
  previewEntry: string | null;
  capabilities: SandboxCapabilitiesStatus;
  pythonEngine: PythonEngineMode;
  strictOffline: boolean;
  filesRef: React.RefObject<SandboxFileEntry[]>;
  fileContentsRef: React.RefObject<Record<string, string>>;
  setFileContents: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setRunning: React.Dispatch<React.SetStateAction<boolean>>;
  setLastError: React.Dispatch<React.SetStateAction<string | null>>;
  setPreviewEntry: React.Dispatch<React.SetStateAction<string | null>>;
  setPreviewNonce: React.Dispatch<React.SetStateAction<number>>;
  setOutputTab: React.Dispatch<React.SetStateAction<SandboxOutputTab>>;
  setSqlQuery: React.Dispatch<React.SetStateAction<string>>;
  setSqlResults: React.Dispatch<React.SetStateAction<SandboxSqlTableResult[]>>;
  setSqlSchema: React.Dispatch<React.SetStateAction<SandboxSqlSchemaTable[]>>;
  setLatestImages: React.Dispatch<React.SetStateAction<SandboxImageOutput[]>>;
  setRuns: React.Dispatch<React.SetStateAction<SandboxRunRecord[]>>;
  setKernelStage: React.Dispatch<React.SetStateAction<PyodideKernelStage>>;
  setKernelStageDetail: React.Dispatch<React.SetStateAction<string>>;
  appendLog: (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => void;
  resolveActiveSessionId: () => Promise<string | null>;
  saveFile: (relPath: string, contentOverride?: string) => Promise<boolean>;
  refreshAll: (overrideSessionId?: string) => Promise<void>;
  interruptNative: () => void;
  runNativePythonStream?: (opts: {
    sid: string;
    code: string;
    entryFile?: string;
    mode?: "warm" | "clean" | "cell" | "debug";
  }) => Promise<{
    outcome: "ok" | "error" | "timeout";
    stdout: string;
    stderr: string;
    images: SandboxImageOutput[];
    tables: SandboxSqlTableResult[];
    durationMs: number;
  }>;
}) {
  const {
    locale, projectId, activePath, previewEntry, capabilities, pythonEngine,
    strictOffline, filesRef, fileContentsRef, setRunning, setLastError,
    setPreviewEntry, setPreviewNonce, setOutputTab, setSqlQuery, setSqlResults, setSqlSchema,
    setLatestImages, setRuns, setKernelStage, setKernelStageDetail, appendLog,
    resolveActiveSessionId, saveFile, runNativePythonStream, interruptNative,
  } = args;

  const busy = useRef(false);
  const [stopExecution, setStopExecution] = useState<(() => void) | null>(null);
  const executeCodeSnippet = useCallback(
    async (opts: {
      kind: "python" | "javascript" | "typescript" | "sql" | "web";
      code: string;
      entryFile?: string;
      pythonMode?: "warm" | "clean" | "cell" | "debug";
      saveEntry?: boolean;
    }) => {
      if (busy.current) return null;
      busy.current = true;
      setRunning(true);
      setLastError(null);
      try {
        const sid = await resolveActiveSessionId();
        if (!sid) return null;
        if (opts.saveEntry && opts.entryFile && !(await saveFile(opts.entryFile, opts.code))) return null;
        if (opts.kind === "web") {
          const entry = opts.entryFile || activePath || previewEntry;
          if (entry) {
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
          void listSandboxRunsApi(sid).then((r) => setRuns(r.runs)).catch(() => {});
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
            pythonEngine === "local" && capabilities.localRuntimeEnabled && capabilities.localPythonAvailable
              ? "local"
              : "pyodide";
          if (effectiveEngine === "local" && runNativePythonStream) {
            setStopExecution(() => interruptNative);
            setKernelStage("executing");
            setKernelStageDetail("native");
            const res = await runNativePythonStream({
              sid,
              code: opts.code,
              entryFile: opts.entryFile,
              mode: opts.pythonMode ?? "warm",
            });
            setKernelStage(res.outcome === "ok" ? "ready" : "error");
            return res;
          }
          setStopExecution(() => () => resetPythonKernel({ hard: true }));
          const res = await runPythonWorkspaceSnippet({
            sessionId: sid, projectId, code: opts.code, entryFile: opts.entryFile,
            files: filesRef.current, fileContents: fileContentsRef.current, strictOffline,
            engine: effectiveEngine, onLog: appendLog, onError: setLastError,
            onImages: (imgs) => { setLatestImages(imgs); setOutputTab("charts"); },
            onRunsUpdated: setRuns,
            onKernelStatus: (stage, detail) => { setKernelStage(stage); setKernelStageDetail(detail ?? ""); },
          });
          if (res.images.length === 0) setOutputTab("console");
          return res;
        }
        setOutputTab("console");
        setStopExecution(() => resetJsKernel);
        return await runJsWorkspaceSnippet({
          sessionId: sid, projectId, code: opts.code, entryFile: opts.entryFile,
          fileContents: fileContentsRef.current, onLog: appendLog, onError: setLastError, onRunsUpdated: setRuns,
        });
      } catch {
        const message = translations[locale].sandboxActionError;
        setLastError(message);
        appendLog("stderr", message);
        setKernelStage("error");
        return null;
      } finally {
        setStopExecution(null);
        busy.current = false;
        setRunning(false);
      }
    },
    [
      activePath, appendLog, interruptNative, capabilities.localPythonAvailable, capabilities.localRuntimeEnabled,
      locale, fileContentsRef, filesRef, previewEntry, projectId, pythonEngine,
      resolveActiveSessionId, runNativePythonStream, saveFile, setKernelStage, setKernelStageDetail, setLastError,
      setLatestImages, setOutputTab, setPreviewEntry, setPreviewNonce, setRunning, setRuns,
      setSqlResults, setSqlSchema, strictOffline,
    ]
  );

  const runActiveFile = useCallback(async (pythonMode: "warm" | "clean" | "debug" = "warm") => {
    if (!activePath) return;
    const finalCode = fileContentsRef.current[activePath];
    if (finalCode === undefined) return;
    const kind = detectRuntimeForPath(activePath);
    if (kind === "sql") setSqlQuery(finalCode);
    await executeCodeSnippet({
      kind: kind === "js" ? "typescript" : kind,
      code: finalCode,
      entryFile: activePath,
      saveEntry: args.dirtyPaths.has(activePath),
      pythonMode,
    });
  }, [activePath, args.dirtyPaths, executeCodeSnippet, fileContentsRef, setSqlQuery]);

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
    [appendLog, projectId, resolveActiveSessionId, setLastError, setRunning, setRuns]
  );

  return { executeCodeSnippet, runActiveFile, runLocalCommand, stopExecution };
}
