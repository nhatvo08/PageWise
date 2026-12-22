"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  Upload,
  X,
  CheckCircle2,
  Loader2,
  Archive,
  FolderSync,
  AlertTriangle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  getVaultSyncConfigApi,
  importVaultZipApi,
  syncVaultFolderApi,
  type VaultFolderSyncSummary,
} from "../../api";

interface VaultImportExportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function VaultImportExportModal({
  open,
  onClose,
  onImported,
}: VaultImportExportModalProps) {
  const { t, locale } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [conflictMode, setConflictMode] = useState<
    "skip" | "overwrite" | "duplicate"
  >("skip");
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{
    foldersCreated: number;
    notesImported: number;
    notesUpdated: number;
    notesSkipped: number;
    canvasesImported: number;
    warnings: string[];
  } | null>(null);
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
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

        {/* Export Section */}
        <section
          className="rounded-xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {t("vaultExportZipDesc")}
          </p>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportZip()}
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
            <span>{t("vaultExportZipBtn")}</span>
          </button>
        </section>

        {/* Import Section */}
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
              onChange={(e) =>
                setConflictMode(
                  e.target.value as "skip" | "overwrite" | "duplicate"
                )
              }
              className="w-full min-w-0 truncate rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <option value="skip">{t("vaultImportConflictSkip")}</option>
              <option value="overwrite">{t("vaultImportConflictOverwrite")}</option>
              <option value="duplicate">{t("vaultImportConflictDuplicate")}</option>
            </select>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            onChange={(e) => void handleFileChange(e)}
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
            <span>{t("vaultImportZipBtn")}</span>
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

        {/* Two-Way Local Obsidian / Git Folder Sync */}
        <section
          className="rounded-xl border p-3.5 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <FolderSync
              className="h-4 w-4"
              style={{ color: "var(--accent)" }}
            />
            <span>
              {locale === "vi"
                ? "Đồng bộ 2 chiều thư mục Obsidian / Git"
                : "Two-Way Obsidian / Git Folder Sync"}
            </span>
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
            {locale === "vi"
              ? "Đồng bộ ghi chú Markdown 2 chiều với một thư mục local (tự tạo file conflict riêng nếu cả 2 phía cùng sửa)."
              : "Sync Markdown notes two-way with a local folder (creates safe conflict copies when both sides changed)."}
          </p>
          <input
            value={syncDir}
            onChange={(e) => setSyncDir(e.target.value)}
            placeholder={
              locale === "vi"
                ? "VD: D:\\Obsidian\\PageWiseVault hoặc /home/user/vault"
                : "e.g. D:\\Obsidian\\PageWiseVault or /home/user/vault"
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!syncDir.trim() || syncing}
              onClick={() => void handleFolderSync(true)}
              className="rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {locale === "vi" ? "Xem trước" : "Preview"}
            </button>
            <button
              type="button"
              disabled={!syncDir.trim() || syncing}
              onClick={() => void handleFolderSync(false)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {syncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FolderSync className="h-3.5 w-3.5" />
              )}
              <span>
                {locale === "vi" ? "Đồng bộ 2 chiều ngay" : "Sync Folder Now"}
              </span>
            </button>
          </div>

          {syncResult && (
            <div
              className="rounded-lg border p-2.5 text-[11px] space-y-1"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
              }}
            >
              <div className="font-semibold" style={{ color: "var(--accent)" }}>
                {syncResult.dryRun
                  ? locale === "vi"
                    ? "Bản xem trước đồng bộ (chưa ghi file):"
                    : "Sync dry-run preview:"
                  : locale === "vi"
                    ? "Đồng bộ thư mục hoàn tất!"
                    : "Folder sync completed!"}
              </div>
              <p>
                Push: +{syncResult.pushedCreated} / ~{syncResult.pushedUpdated} ·
                Pull: +{syncResult.pulledCreated} / ~{syncResult.pulledUpdated}
                {(syncResult.trashedOnDisk > 0 || syncResult.deletedInDb > 0) && (
                  <>
                    {" "}
                    · {locale === "vi" ? "Đã dọn" : "Removed"}:{" "}
                    {syncResult.trashedOnDisk > 0
                      ? `${syncResult.trashedOnDisk} → .pagewise-trash`
                      : ""}
                    {syncResult.trashedOnDisk > 0 && syncResult.deletedInDb > 0
                      ? ", "
                      : ""}
                    {syncResult.deletedInDb > 0
                      ? `${syncResult.deletedInDb} DB`
                      : ""}
                  </>
                )}{" "}
                · {locale === "vi" ? "Không đổi" : "Unchanged"}:{" "}
                {syncResult.unchanged}
              </p>
              {syncResult.truncated && (
                <div
                  className="flex items-start gap-1.5 pt-1"
                  style={{ color: "#b45309" }}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    {locale === "vi"
                      ? "Thư mục có quá nhiều file: lần đồng bộ này chỉ xử lý một phần và đã tạm dừng việc suy luận/xóa note để tránh mất dữ liệu."
                      : "The folder has too many files: this sync processed only part of them and skipped delete/push inference to avoid data loss."}
                  </span>
                </div>
              )}
              {syncResult.trashedFiles && syncResult.trashedFiles.length > 0 && (
                <div className="pt-1 space-y-0.5 text-[10px]" style={{ color: "var(--text-secondary)" }}>
                  <div className="font-medium">
                    {locale === "vi"
                      ? "File đã chuyển vào .pagewise-trash/:"
                      : "Files moved to .pagewise-trash/:"}
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 font-mono">
                    {syncResult.trashedFiles.slice(0, 5).map((tf, i) => (
                      <li key={i} className="truncate" title={tf.trashRelPath}>
                        {tf.originalRelPath} → {tf.trashRelPath}
                      </li>
                    ))}
                    {syncResult.trashedFiles.length > 5 && (
                      <li className="list-none -ml-4 font-sans opacity-75">
                        +{syncResult.trashedFiles.length - 5}
                      </li>
                    )}
                  </ul>
                </div>
              )}
              {syncResult.conflicts.length > 0 && (
                <div
                  className="pt-1 space-y-1"
                  style={{ color: "#b45309" }}
                >
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      {syncResult.conflicts.length}{" "}
                      {locale === "vi"
                        ? "xung đột đã lưu thành file Conflict riêng (không tự ghi đè):"
                        : "conflict(s) preserved as separate conflict files:"}
                    </span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[10px] font-mono">
                    {syncResult.conflicts.slice(0, 6).map((c, i) => (
                      <li key={i} className="truncate" title={c.conflictFile}>
                        {c.title}: {c.conflictFile}
                      </li>
                    ))}
                    {syncResult.conflicts.length > 6 && (
                      <li className="list-none -ml-5 font-sans opacity-80">
                        +{syncResult.conflicts.length - 6}
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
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
