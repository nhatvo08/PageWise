"use client";

import { useEffect, useRef, useState } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { Download, Upload, X, CheckCircle2, Loader2, Archive } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  getVaultSyncConfigApi, importVaultZipApi, syncVaultFolderApi, type VaultFolderSyncSummary,
} from "../../api";
import { SyncOptions } from "./SyncOptions";

type ConflictMode = "skip" | "overwrite" | "duplicate";

interface ImportSummary {
  foldersCreated: number;
  notesImported: number;
  notesUpdated: number;
  notesSkipped: number;
  canvasesImported: number;
  warnings: string[];
}

interface VaultImportExportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

async function downloadVaultZipArchive(): Promise<void> {
  const res = await fetch("/api/notes/vault/export");
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Export failed");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const disposition = res.headers.get("content-disposition") || "";
  const nameMatch = /filename="?([^";\n]+)"?/i.exec(disposition);
  a.download = nameMatch?.[1] || "pagewise-vault.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function VaultExportSection({
  exporting,
  onExport,
  description,
  buttonLabel,
}: {
  exporting: boolean;
  onExport: () => void;
  description: string;
  buttonLabel: string;
}) {
  return (
    <section
      className="rounded-xl border p-3.5 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
        {description}
      </p>
      <button
        type="button"
        disabled={exporting}
        onClick={onExport}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-foreground)",
        }}
      >
        {exporting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        <span>{buttonLabel}</span>
      </button>
    </section>
  );
}

function VaultImportSection({
  locale,
  conflictMode,
  onChangeConflictMode,
  fileInputRef,
  importing,
  onFileChange,
  error,
  summary,
  labels,
}: {
  locale: "vi" | "en";
  conflictMode: ConflictMode;
  onChangeConflictMode: (mode: ConflictMode) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  importing: boolean;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error: string | null;
  summary: ImportSummary | null;
  labels: {
    skip: string;
    overwrite: string;
    duplicate: string;
    importBtn: string;
  };
}) {
  return (
    <section
      className="rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="space-y-1.5">
        <label
          className="block text-[11px] font-semibold"
          style={{ color: "var(--text-secondary)" }}
        >
          {locale === "vi" ? "Khi gặp ghi chú trùng tên:" : "Duplicate handling:"}
        </label>
        <select
          value={conflictMode}
          onChange={(e) => onChangeConflictMode(e.target.value as ConflictMode)}
          className="w-full min-w-0 truncate rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <option value="skip">{labels.skip}</option>
          <option value="overwrite">{labels.overwrite}</option>
          <option value="duplicate">{labels.duplicate}</option>
        </select>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".zip"
        onChange={onFileChange}
        className="hidden"
      />

      <button
        type="button"
        disabled={importing}
        onClick={() => fileInputRef.current?.click()}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--accent)",
          color: "var(--accent)",
        }}
      >
        {importing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Upload className="h-4 w-4" />
        )}
        <span>{labels.importBtn}</span>
      </button>

      {error && (
        <p className="text-xs" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      )}

      {summary && (
        <div
          className="rounded-lg border p-2.5 text-xs space-y-1"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        >
          <div className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--accent)" }}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Nhập Vault thành công!" : "Vault imported!"}</span>
          </div>
          <p className="text-[11px]">
            {locale === "vi" ? "Thư mục" : "Folders"}: +{summary.foldersCreated} ·{" "}
            {locale === "vi" ? "Ghi chú" : "Notes"}: +{summary.notesImported}
            {summary.notesUpdated > 0 ? ` / ~${summary.notesUpdated}` : ""}
            {summary.notesSkipped > 0
              ? ` / ${locale === "vi" ? "bỏ qua" : "skipped"} ${summary.notesSkipped}`
              : ""}{" "}
            · Canvas: +{summary.canvasesImported}
          </p>
          {summary.warnings.length > 0 && (
            <ul className="mt-1 list-disc pl-4 text-[10px] opacity-85 space-y-0.5">
              {summary.warnings.slice(0, 6).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
              {summary.warnings.length > 6 && (
                <li className="list-none -ml-4 font-medium opacity-75">
                  {locale === "vi"
                    ? `+${summary.warnings.length - 6} cảnh báo khác`
                    : `+${summary.warnings.length - 6} more warnings`}
                </li>
              )}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export function VaultImportExportModal({
  open,
  onClose,
  onImported,
}: VaultImportExportModalProps) {
  const { t, locale } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [conflictMode, setConflictMode] = useState<ConflictMode>("skip");
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [syncDir, setSyncDir] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false);
  const [syncResult, setSyncResult] = useState<VaultFolderSyncSummary | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setError(null);
      setSummary(null);
      setSyncResult(null);
      getVaultSyncConfigApi()
        .then((cfg) => {
          if (cfg.directory) setSyncDir(cfg.directory);
        })
        .catch(() => {});
    }
  }, [open]);

  useEscapeKey(open, onClose);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError(null);
    setSummary(null);
    try {
      const res = await importVaultZipApi(file, conflictMode);
      setSummary(res);
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExportZip = async () => {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      await downloadVaultZipArchive();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleFolderSync = async (dryRun: boolean, confirmed = false) => {
    if (!syncDir.trim() || syncing) return;
    if (!dryRun && !confirmed) {
      setSyncConfirmOpen(true);
      return;
    }
    setSyncConfirmOpen(false);
    setSyncing(true);
    setError(null);
    try {
      const res = await syncVaultFolderApi({
        directory: syncDir.trim(),
        dryRun,
      });
      setSyncResult(res.result);
      if (
        !dryRun &&
        (res.result.pulledCreated > 0 ||
          res.result.pulledUpdated > 0 ||
          res.result.deletedInDb > 0)
      ) {
        onImported();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Folder sync failed");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border p-5 shadow-2xl space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <Archive className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>{t("vaultImportExport")}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <VaultExportSection
          exporting={exporting}
          onExport={() => void handleExportZip()}
          description={t("vaultExportZipDesc")}
          buttonLabel={t("vaultExportZipBtn")}
        />

        <VaultImportSection
          locale={locale}
          conflictMode={conflictMode}
          onChangeConflictMode={setConflictMode}
          fileInputRef={fileInputRef}
          importing={importing}
          onFileChange={(e) => void handleFileChange(e)}
          error={error}
          summary={summary}
          labels={{
            skip: t("vaultImportConflictSkip"),
            overwrite: t("vaultImportConflictOverwrite"),
            duplicate: t("vaultImportConflictDuplicate"),
            importBtn: t("vaultImportZipBtn"),
          }}
        />

        <SyncOptions {...{ locale, syncDir, setSyncDir, syncing, handleFolderSync, syncResult }} />
      </div>

      <ConfirmDialog
        open={syncConfirmOpen}
        title={
          locale === "vi"
            ? "Xác nhận đồng bộ thư mục 2 chiều"
            : "Confirm 2-way folder sync"
        }
        description={
          locale === "vi"
            ? `Đồng bộ sẽ đọc/ghi/di chuyển các file .md trong thư mục:\n${syncDir.trim()}\n\nChỉ tiếp tục nếu đây là thư mục Obsidian/Git bạn muốn đồng bộ.`
            : `Sync will read/write/move .md files inside:\n${syncDir.trim()}\n\nContinue only if this is the Obsidian/Git folder you want to sync with.`
        }
        confirmLabel={locale === "vi" ? "Tiếp tục đồng bộ" : "Continue sync"}
        cancelLabel={t("cancel")}
        danger={false}
        loading={syncing}
        onCancel={() => setSyncConfirmOpen(false)}
        onConfirm={() => void handleFolderSync(false, true)}
      />
    </div>
  );
}
