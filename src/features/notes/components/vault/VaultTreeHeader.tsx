"use client";

import { FolderPlus, FilePlus2, LayoutDashboard, Paperclip } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

interface VaultTreeHeaderProps {
  t: ReturnType<typeof useApp>["t"];
  locale: "vi" | "en";
  onCreateNote: (folderId?: string | null, documentId?: string | null) => void;
  scopeFilter: string;
  setCreatingFolderParent: React.Dispatch<React.SetStateAction<string | null | undefined>>;
  setNewFolderName: React.Dispatch<React.SetStateAction<string>>;
  onCreateCanvas: (folderId?: string | null) => void;
  onUploadDocRoot?: () => void;
}

export function VaultTreeHeader({
  t, locale, onCreateNote, scopeFilter, setCreatingFolderParent, setNewFolderName,
  onCreateCanvas, onUploadDocRoot,
}: VaultTreeHeaderProps) {
  return (
    <div
      className="flex min-w-0 items-center justify-between gap-1 border-b px-2 py-2 shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span
        className="min-w-0 truncate text-[11px] font-bold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
        title={t("vaultTitle")}
      >
        {t("vaultTitle")}
      </span>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() =>
            onCreateNote(
              null,
              scopeFilter !== "all" &&
                scopeFilter !== "standalone" &&
                scopeFilter !== "pinned"
                ? scopeFilter
                : null
            )
          }
          className="rounded-md p-2.5 md:p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          title={t("vaultNewStandaloneNote")}
        >
          <FilePlus2 className="h-3.5 w-3.5" />
        </button>
        {onUploadDocRoot && (
          <button
            type="button"
            onClick={onUploadDocRoot}
            className="rounded-md p-2.5 md:p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: "var(--accent)" }}
            title={
              locale === "vi"
                ? "Tải tài liệu từ máy tạo ghi chú thông minh"
                : "Upload local document as smart note"
            }
          >
            <Paperclip className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setCreatingFolderParent(null);
            setNewFolderName("");
          }}
          className="rounded-md p-2.5 md:p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          title={t("vaultNewFolder")}
        >
          <FolderPlus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onCreateCanvas(null)}
          className="rounded-md p-2.5 md:p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
          title={t("vaultNewCanvas")}
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
