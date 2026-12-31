"use client";

import { useState } from "react";
import { Loader2, FolderSync, AlertTriangle, FolderOpen } from "lucide-react";
import { type VaultFolderSyncSummary } from "../../api";
import { LocalFolderBrowserModal } from "./settings/LocalFolderBrowserModal";

interface SyncOptionsProps {
  locale: "vi" | "en";
  syncDir: string;
  setSyncDir: React.Dispatch<React.SetStateAction<string>>;
  syncing: boolean;
  handleFolderSync: (dryRun: boolean, confirmed?: boolean) => Promise<void>;
  syncResult: VaultFolderSyncSummary | null;
}

export function SyncOptions({ locale, syncDir, setSyncDir, syncing, handleFolderSync, syncResult }: SyncOptionsProps) {
  const [browserOpen, setBrowserOpen] = useState(false);
  return (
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
      <div className="flex items-center gap-1.5">
        <input
          value={syncDir}
          onChange={(e) => setSyncDir(e.target.value)}
          placeholder={
            locale === "vi"
              ? "VD: D:\\Obsidian\\PageWiseVault hoặc /home/user/vault"
              : "e.g. D:\\Obsidian\\PageWiseVault or /home/user/vault"
          }
          className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <button
          type="button"
          onClick={() => setBrowserOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)] shrink-0"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <FolderOpen className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{locale === "vi" ? "Chọn..." : "Browse..."}</span>
        </button>
      </div>
      <LocalFolderBrowserModal
        open={browserOpen}
        locale={locale}
        initialPath={syncDir}
        onClose={() => setBrowserOpen(false)}
        onSelect={(selected) => setSyncDir(selected)}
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
  );
}
