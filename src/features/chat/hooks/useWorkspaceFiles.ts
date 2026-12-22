"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatWorkspaceFileItem } from "../types";

export interface UploadableWorkspaceEntry {
  file: File;
  relativePath?: string;
}

interface WebkitFileSystemEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (cb: (file: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      cb: (entries: WebkitFileSystemEntry[]) => void,
      err?: (e: unknown) => void
    ) => void;
  };
}

async function readEntryRecursive(
  entry: WebkitFileSystemEntry,
  prefix = ""
): Promise<UploadableWorkspaceEntry[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file!(
        (file) => {
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          resolve([{ file, relativePath: rel }]);
        },
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const allEntries: WebkitFileSystemEntry[] = [];
    await new Promise<void>((resolve) => {
      const readBatch = () => {
        reader.readEntries(
          (batch) => {
            if (!batch || batch.length === 0) {
              resolve();
              return;
            }
            allEntries.push(...batch);
            readBatch();
          },
          () => resolve()
        );
      };
      readBatch();
    });
    const out: UploadableWorkspaceEntry[] = [];
    for (const child of allEntries) {
      out.push(...(await readEntryRecursive(child, nextPrefix)));
    }
    return out;
  }
  return [];
}

/**
 * Extracts both individual files and recursively traversed folders from a
 * drag-and-drop DataTransfer object while preserving relative folder paths.
 */
export async function extractDroppedWorkspaceEntries(
  dataTransfer: DataTransfer
): Promise<UploadableWorkspaceEntry[]> {
  const items = Array.from(dataTransfer.items ?? []);
  const webkitEntries = items
    .map((item) => {
      const fn = (item as DataTransferItem & { webkitGetAsEntry?: () => WebkitFileSystemEntry | null })
        .webkitGetAsEntry;
      return typeof fn === "function" ? fn.call(item) : null;
    })
    .filter((e): e is WebkitFileSystemEntry => Boolean(e));

  if (webkitEntries.length > 0) {
    const collected: UploadableWorkspaceEntry[] = [];
    for (const entry of webkitEntries) {
      collected.push(...(await readEntryRecursive(entry)));
    }
    if (collected.length > 0) return collected;
  }

  return Array.from(dataTransfer.files ?? []).map((file) => ({
    file,
    relativePath:
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name,
  }));
}

export function fileListToWorkspaceEntries(
  fileList: FileList | File[]
): UploadableWorkspaceEntry[] {
  return Array.from(fileList).map((file) => ({
    file,
    relativePath:
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name,
  }));
}

export function useWorkspaceFiles(opts: {
  sessionId?: string | null;
  projectId?: string | null;
}) {
  const { sessionId, projectId } = opts;
  const [files, setFiles] = useState<ChatWorkspaceFileItem[]>([]);
  const [pendingUploads, setPendingUploads] = useState(0);
  const scope = useRef({ sessionId, projectId });
  scope.current = { sessionId, projectId };
  const requestSeq = useRef(0);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (sessionId !== scope.current.sessionId || projectId !== scope.current.projectId) return;
    const request = ++requestSeq.current;
    if (!sessionId && !projectId) {
      setFiles([]);
      return;
    }
    const params = new URLSearchParams();
    if (sessionId) params.set("sessionId", sessionId);
    if (projectId) params.set("projectId", projectId);
    try {
      const res = await fetch(`/api/chat/workspace-files?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { files?: ChatWorkspaceFileItem[] };
      if (request !== requestSeq.current || sessionId !== scope.current.sessionId ||
          projectId !== scope.current.projectId) return;
      setFiles(Array.isArray(data.files) ? data.files : []);
    } catch {
      // ignore transient fetch error
    }
  }, [sessionId, projectId]);

  useEffect(() => {
    setFiles([]);
    setNotice(null);
    void refresh();
  }, [refresh]);

  const uploadEntries = useCallback(
    async (
      entries: UploadableWorkspaceEntry[],
      targetScope?: { sessionId?: string | null; projectId?: string | null }
    ) => {
      const effSessionId = targetScope?.sessionId ?? sessionId ?? null;
      const effProjectId = targetScope?.projectId ?? projectId ?? null;
      if ((!effSessionId && !effProjectId) || entries.length === 0) return;

      const isCurrent = () => effSessionId
        ? effSessionId === scope.current.sessionId
        : effProjectId === scope.current.projectId && !scope.current.sessionId;
      setPendingUploads((n) => n + 1);
      setNotice(null);
      try {
        const form = new FormData();
        if (effSessionId) form.append("sessionId", effSessionId);
        else if (effProjectId) form.append("projectId", effProjectId);

        for (const entry of entries) {
          form.append("files", entry.file);
          form.append("paths", entry.relativePath || entry.file.name);
        }

        const res = await fetch("/api/chat/workspace-files", {
          method: "POST",
          body: form,
        });
        const data = (await res.json()) as {
          files?: ChatWorkspaceFileItem[];
          uploaded?: ChatWorkspaceFileItem[];
          skipped?: Array<{ path: string; reason: string }>;
          error?: string;
        };
        if (!isCurrent()) return;
        if (!res.ok) {
          setNotice(data.error || "Upload failed");
          return;
        }
        if (Array.isArray(data.files)) {
          requestSeq.current += 1;
          setFiles(data.files);
        } else {
          await refresh();
        }
        const skippedCount = data.skipped?.length ?? 0;
        const uploadedCount = data.uploaded?.length ?? 0;
        if (skippedCount > 0) {
          setNotice(
            uploadedCount > 0
              ? `+${uploadedCount} files (${skippedCount} skipped)`
              : `${skippedCount} file(s) skipped (${data.skipped?.[0]?.reason || "unsupported"})`
          );
        }
      } catch (err) {
        if (isCurrent()) setNotice(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setPendingUploads((n) => n - 1);
      }
    },
    [sessionId, projectId, refresh]
  );

  const removeFile = useCallback(async (id: string) => {
    try {
      const res = await fetch(
        `/api/chat/workspace-files?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        if (scope.current.sessionId !== sessionId || scope.current.projectId !== projectId) return;
        requestSeq.current += 1;
        setFiles((prev) => prev.filter((f) => f.id !== id));
      }
    } catch {
      // ignore
    }
  }, [projectId, sessionId]);

  const pinFileToProject = useCallback(
    async (fileId: string, targetProjectId: string) => {
      try {
        const res = await fetch("/api/chat/workspace-files", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileId, projectId: targetProjectId }),
        });
        if (res.ok) {
          await refresh();
        }
      } catch {
        // ignore
      }
    },
    [refresh]
  );

  return {
    files,
    uploading: pendingUploads > 0,
    notice,
    clearNotice: () => setNotice(null),
    refresh,
    uploadEntries,
    removeFile,
    pinFileToProject,
  };
}
