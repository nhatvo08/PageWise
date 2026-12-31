"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FolderOpen,
  FolderSync,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { KnowledgeWorkspaceSettings, VaultSyncMode } from "@/features/settings";
import { getVaultSyncConfigApi } from "../../../api";
import {
  fetchVaultSyncConflictsApi,
  resolveVaultSyncConflictApi,
  syncVaultFolderAdvancedApi,
  type VaultSyncConflictClientItem,
} from "../../../vault-extras-api";
import { LocalFolderBrowserModal } from "./LocalFolderBrowserModal";
import { VaultSyncConflictsPanel } from "./VaultSyncConflictsPanel";

interface VaultLocalSyncTabProps {
  locale: "vi" | "en";
  settings: KnowledgeWorkspaceSettings;
  onPatchSettings: (partial: Partial<KnowledgeWorkspaceSettings>) => void;
  onVaultMutated: () => void;
}

function VaultSyncOptions({
  locale, settings, onPatchSettings,
}: Omit<VaultLocalSyncTabProps, "onVaultMutated">) {
  const isVi = locale === "vi";
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
        <label className="space-y-1">
          <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Chế độ chiều đồng bộ" : "Sync direction"}
          </span>
          <select
            value={settings.vaultSyncMode}
            onChange={(e) =>
              onPatchSettings({ vaultSyncMode: e.target.value as VaultSyncMode })
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="two_way">
              {isVi ? "2 chiều (PageWise ⇄ Thư mục máy)" : "Two-way (PageWise ⇄ Local)"}
            </option>
            <option value="push_only">
              {isVi ? "Chỉ đẩy ra máy (PageWise → Local)" : "Push only (PageWise → Local)"}
            </option>
            <option value="pull_only">
              {isVi ? "Chỉ kéo về (Local → PageWise)" : "Pull only (Local → PageWise)"}
            </option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Chu kỳ tự động đồng bộ" : "Auto-sync interval"}
          </span>
          <select
            value={settings.vaultSyncIntervalSec}
            disabled={!settings.vaultSyncAutoEnabled}
            onChange={(e) =>
              onPatchSettings({ vaultSyncIntervalSec: Number(e.target.value) })
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value={15}>{isVi ? "Mỗi 15 giây" : "Every 15 seconds"}</option>
            <option value={30}>{isVi ? "Mỗi 30 giây" : "Every 30 seconds"}</option>
            <option value={60}>{isVi ? "Mỗi 1 phút" : "Every 1 minute"}</option>
            <option value={300}>{isVi ? "Mỗi 5 phút" : "Every 5 minutes"}</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <label
          className="flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.vaultSyncAutoEnabled}
            onChange={(e) =>
              onPatchSettings({ vaultSyncAutoEnabled: e.target.checked })
            }
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">
            {isVi ? "Tự động đồng bộ nền" : "Auto-sync background"}
          </span>
        </label>

        <label
          className="flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.vaultSyncIncludeAttachments}
            onChange={(e) =>
              onPatchSettings({ vaultSyncIncludeAttachments: e.target.checked })
            }
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">
            {isVi ? "Gồm tệp đính kèm (_assets)" : "Include attachments (_assets)"}
          </span>
        </label>

        <label
          className="flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.vaultSyncIncludeCanvases}
            onChange={(e) =>
              onPatchSettings({ vaultSyncIncludeCanvases: e.target.checked })
            }
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">
            {isVi ? "Gồm bảng Canvas (.canvas)" : "Include Canvases (.canvas)"}
          </span>
        </label>
      </div>
    </>
  );
}

export function VaultLocalSyncTab({
  locale,
  settings,
  onPatchSettings,
  onVaultMutated,
}: VaultLocalSyncTabProps) {
  const isVi = locale === "vi";
  const [syncDir, setSyncDir] = useState("");
  const [browserOpen, setBrowserOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<
    Awaited<ReturnType<typeof syncVaultFolderAdvancedApi>>["result"] | null
  >(null);
  const [conflicts, setConflicts] = useState<VaultSyncConflictClientItem[]>([]);
  const [expandedConflict, setExpandedConflict] = useState<string | null>(null);
  const [resolvingFile, setResolvingFile] = useState<string | null>(null);

  const loadConfigAndConflicts = useCallback(async () => {
    try {
      const cfg = await getVaultSyncConfigApi();
      if (cfg.directory) {
        setSyncDir(cfg.directory);
        const cRes = await fetchVaultSyncConflictsApi(cfg.directory);
        setConflicts(cRes.conflicts || []);
      }
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    void loadConfigAndConflicts();
  }, [loadConfigAndConflicts]);

  const handleSync = async (dryRun: boolean) => {
    if (!syncDir.trim() || syncing) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await syncVaultFolderAdvancedApi({
        directory: syncDir.trim(),
        dryRun,
        mode: settings.vaultSyncMode,
        includeAttachments: settings.vaultSyncIncludeAttachments,
        includeCanvases: settings.vaultSyncIncludeCanvases,
      });
      setLastResult(res.result);
      if (!dryRun) {
        const cRes = await fetchVaultSyncConflictsApi(syncDir.trim()).catch(() => ({
          conflicts: [],
        }));
        setConflicts(cRes.conflicts || []);
        if (
          res.result.pulledCreated > 0 ||
          res.result.pulledUpdated > 0 ||
          res.result.deletedInDb > 0 ||
          (res.result.canvasesPulled ?? 0) > 0
        ) {
          onVaultMutated();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleResolveConflict = async (
    conflictFile: string,
    resolution: "keep_db" | "keep_disk" | "keep_both"
  ) => {
    setResolvingFile(conflictFile);
    setError(null);
    try {
      await resolveVaultSyncConflictApi({
        directory: syncDir.trim() || undefined,
        conflictFile,
        resolution,
      });
      setConflicts((prev) => prev.filter((c) => c.conflictFile !== conflictFile));
      if (expandedConflict === conflictFile) setExpandedConflict(null);
      if (resolution !== "keep_db") onVaultMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve conflict");
    } finally {
      setResolvingFile(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Directory Picker */}
      <section
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <FolderSync className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <div>
            <h4 className="text-xs font-bold">
              {isVi ? "Đồng bộ thư mục ngay trên máy Local" : "Local Folder Synchronization"}
            </h4>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Đồng bộ Markdown (.md), tệp đính kèm (_assets/) và Canvas (.canvas) trực tiếp với thư mục Obsidian / Git trên máy bạn."
                : "Sync Markdown (.md), attachments (_assets/), and Canvases (.canvas) directly with a local Obsidian / Git folder."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            value={syncDir}
            onChange={(e) => setSyncDir(e.target.value)}
            placeholder={
              isVi
                ? "VD: D:\\Obsidian\\PageWiseVault"
                : "e.g. D:\\Obsidian\\PageWiseVault"
            }
            className="flex-1 rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <button
            type="button"
            onClick={() => setBrowserOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <FolderOpen className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>{isVi ? "Chọn thư mục..." : "Browse..."}</span>
          </button>
        </div>

        {/* Mode & Options */}
        <VaultSyncOptions {...{ locale, settings, onPatchSettings }} />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!syncDir.trim() || syncing}
            onClick={() => void handleSync(true)}
            className="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-45"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isVi ? "Xem trước (Dry-run)" : "Preview (Dry-run)"}
          </button>
          <button
            type="button"
            disabled={!syncDir.trim() || syncing}
            onClick={() => void handleSync(false)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{isVi ? "Đồng bộ ngay" : "Sync Now"}</span>
          </button>
        </div>

        {error && (
          <div
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            {error}
          </div>
        )}

        {lastResult && (
          <div
            className="rounded-lg border p-3 text-[11.5px] space-y-1"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--accent)" }}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                {lastResult.dryRun
                  ? isVi
                    ? "Bản xem trước đồng bộ:"
                    : "Dry-run preview:"
                  : isVi
                    ? "Đồng bộ hoàn tất!"
                    : "Sync completed!"}
              </span>
            </div>
            <p style={{ color: "var(--text-secondary)" }}>
              Notes — Push: +{lastResult.pushedCreated} / ~{lastResult.pushedUpdated} · Pull: +
              {lastResult.pulledCreated} / ~{lastResult.pulledUpdated} ·{" "}
              {isVi ? "Không đổi" : "Unchanged"}: {lastResult.unchanged}
              {lastResult.deletedInDb > 0
                ? ` · ${lastResult.deletedInDb} → ${isVi ? "Thùng rác" : "Trash"}`
                : ""}
            </p>
            {((lastResult.attachmentsPushed ?? 0) > 0 ||
              (lastResult.attachmentsPulled ?? 0) > 0 ||
              (lastResult.canvasesPushed ?? 0) > 0 ||
              (lastResult.canvasesPulled ?? 0) > 0) && (
              <p style={{ color: "var(--text-secondary)" }}>
                {isVi ? "Đính kèm" : "Attachments"}: ↑{lastResult.attachmentsPushed ?? 0} / ↓
                {lastResult.attachmentsPulled ?? 0} · Canvas: ↑{lastResult.canvasesPushed ?? 0} / ↓
                {lastResult.canvasesPulled ?? 0}
              </p>
            )}
          </div>
        )}
      </section>

      <VaultSyncConflictsPanel
        locale={locale}
        conflicts={conflicts}
        expandedConflict={expandedConflict}
        resolvingFile={resolvingFile}
        onToggleExpand={setExpandedConflict}
        onResolve={(file, res) => void handleResolveConflict(file, res)}
      />

      <LocalFolderBrowserModal
        open={browserOpen}
        locale={locale}
        initialPath={syncDir}
        onClose={() => setBrowserOpen(false)}
        onSelect={(selected) => setSyncDir(selected)}
      />
    </div>
  );
}
