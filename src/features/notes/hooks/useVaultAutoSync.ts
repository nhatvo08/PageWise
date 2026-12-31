"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePreferences } from "@/features/settings";
import { getVaultSyncConfigApi } from "../api";
import { syncVaultFolderAdvancedApi } from "../vault-extras-api";

export type VaultAutoSyncStatus = "unconfigured" | "idle" | "syncing" | "synced" | "error";

export function useVaultAutoSync(onRemotePulled: () => void) {
  const kw = usePreferences().knowledgeWorkspaceSettings;
  const [directory, setDirectory] = useState("");
  const [status, setStatus] = useState<VaultAutoSyncStatus>("unconfigured");
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [conflictCount, setConflictCount] = useState(0);
  const syncingRef = useRef(false);
  const onPulledRef = useRef(onRemotePulled);
  onPulledRef.current = onRemotePulled;

  const refreshConfig = useCallback(async () => {
    try {
      const res = (await getVaultSyncConfigApi()) as {
        directory: string;
        conflictCount?: number;
      };
      setDirectory(res.directory || "");
      setConflictCount(res.conflictCount || 0);
      setStatus(res.directory ? "idle" : "unconfigured");
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshConfig();
  }, [refreshConfig]);

  const runSyncNow = useCallback(async () => {
    if (!directory.trim() || syncingRef.current) return;
    syncingRef.current = true;
    setStatus("syncing");
    try {
      const res = await syncVaultFolderAdvancedApi({
        directory: directory.trim(),
        dryRun: false,
        mode: kw.vaultSyncMode,
        includeAttachments: kw.vaultSyncIncludeAttachments,
        includeCanvases: kw.vaultSyncIncludeCanvases,
      });
      setLastSyncedAt(res.result.lastSyncedAt);
      setConflictCount(res.result.conflicts.length);
      setStatus("synced");
      if (
        res.result.pulledCreated > 0 ||
        res.result.pulledUpdated > 0 ||
        res.result.deletedInDb > 0 ||
        (res.result.canvasesPulled ?? 0) > 0
      ) {
        onPulledRef.current();
      }
    } catch {
      setStatus("error");
    } finally {
      syncingRef.current = false;
    }
  }, [
    directory,
    kw.vaultSyncIncludeAttachments,
    kw.vaultSyncIncludeCanvases,
    kw.vaultSyncMode,
  ]);

  useEffect(() => {
    if (!kw.vaultSyncAutoEnabled || !directory.trim()) return;
    const intervalMs = Math.max(10_000, (kw.vaultSyncIntervalSec || 30) * 1000);
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void runSyncNow();
    }, intervalMs);
    return () => clearInterval(id);
  }, [kw.vaultSyncAutoEnabled, kw.vaultSyncIntervalSec, directory, runSyncNow]);

  return {
    directory,
    status,
    lastSyncedAt,
    conflictCount,
    autoEnabled: kw.vaultSyncAutoEnabled,
    refreshConfig,
    runSyncNow,
  };
}
