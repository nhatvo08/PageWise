"use client";

import { useCallback } from "react";
import {
  applySandboxTemplateApi,
  createSandboxSnapshotApi,
  deleteSandboxFileApi,
  executeSandboxSqlApi,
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
import type { PyodideKernelStage } from "../runtimes/pyodide-kernel";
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
  fileContents: Record<string, string>;
  filesRef: React.RefObject<SandboxFileEntry[]>;
  fileContentsRef: React.RefObject<Record<string, string>>;
  hydrateNotebookRef: React.RefObject<((cells: SandboxNotebookCell[]) => void) | null>;
  setFiles: React.Dispatch<React.SetStateAction<SandboxFileEntry[]>>;
  setFileContents: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setActivePath: React.Dispatch<React.SetStateAction<string | null>>;
  setDirtyPaths: React.Dispatch<React.SetStateAction<Set<string>>>;
  setOutputTab: React.Dispatch<React.SetStateAction<SandboxOutputTab>>;
  setPreviewEntry: React.Dispatch<React.SetStateAction<string | null>>;
  setPreviewNonce: React.Dispatch<React.SetStateAction<number>>;
  resolveActiveSessionId: () => Promise<string | null>;
  refreshAll: (overrideSessionId?: string) => Promise<void>;
  onFilesMutated?: () => void;
}) {
  const {
    sessionId, projectId, locale, activePath, fileContents, filesRef, fileContentsRef,
    hydrateNotebookRef, setFiles, setFileContents, setActivePath, setDirtyPaths,
    setOutputTab, setPreviewEntry, setPreviewNonce, resolveActiveSessionId,
    refreshAll, onFilesMutated,
  } = args;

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
    [fileContents, projectId, sessionId, setActivePath, setFileContents]
  );

  const editFileContent = useCallback(
    (relPath: string, nextContent: string) => {
      setFileContents((prev) => ({ ...prev, [relPath]: nextContent }));
      setDirtyPaths((prev) => new Set(prev).add(relPath));
    },
    [setDirtyPaths, setFileContents]
  );

  const saveFile = useCallback(
    async (relPath: string, contentOverride?: string) => {
      const sid = await resolveActiveSessionId();
      if (!sid) return false;
      await writeSandboxFileApi({
        sessionId: sid, projectId, path: relPath, content: contentOverride ?? fileContents[relPath] ?? "",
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
    [fileContents, onFilesMutated, projectId, refreshAll, resolveActiveSessionId, setDirtyPaths, setPreviewNonce]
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
    [onFilesMutated, projectId, refreshAll, resolveActiveSessionId, setActivePath, setFileContents, setPreviewEntry]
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
    [activePath, onFilesMutated, projectId, refreshAll, sessionId, setActivePath, setFileContents]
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
    [activePath, onFilesMutated, projectId, refreshAll, sessionId, setActivePath, setFileContents]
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
    [
      fileContentsRef, filesRef, hydrateNotebookRef, locale, onFilesMutated, projectId,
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
}) {
  const {
    sessionId, projectId, activePath, dirtyPaths, previewEntry, capabilities, pythonEngine,
    strictOffline, filesRef, fileContentsRef, setFileContents, setRunning, setLastError,
    setPreviewEntry, setPreviewNonce, setOutputTab, setSqlQuery, setSqlResults, setSqlSchema,
    setLatestImages, setRuns, setKernelStage, setKernelStageDetail, appendLog,
    resolveActiveSessionId, saveFile, refreshAll,
  } = args;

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
            pythonEngine === "local" && capabilities.localRuntimeEnabled && capabilities.localPythonAvailable
              ? "local"
              : "pyodide";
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
        return await runJsWorkspaceSnippet({
          sessionId: sid, projectId, code: opts.code, entryFile: opts.entryFile,
          fileContents: fileContentsRef.current, onLog: appendLog, onError: setLastError, onRunsUpdated: setRuns,
        });
      } finally {
        setRunning(false);
      }
    },
    [
      activePath, appendLog, capabilities.localPythonAvailable, capabilities.localRuntimeEnabled,
      dirtyPaths, fileContentsRef, filesRef, previewEntry, projectId, pythonEngine, refreshAll,
      resolveActiveSessionId, saveFile, setKernelStage, setKernelStageDetail, setLastError,
      setLatestImages, setOutputTab, setPreviewEntry, setPreviewNonce, setRunning, setRuns,
      setSqlResults, setSqlSchema, strictOffline,
    ]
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
  }, [activePath, dirtyPaths, executeCodeSnippet, fileContentsRef, projectId, saveFile, sessionId, setFileContents, setSqlQuery]);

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

  return { executeCodeSnippet, runActiveFile, runLocalCommand };
}
