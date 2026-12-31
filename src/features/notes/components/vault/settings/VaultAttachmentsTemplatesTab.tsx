"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileText,
  HardDrive,
  Loader2,
  Paperclip,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { CustomNoteTemplateItem, NoteAttachmentItem } from "@/contracts";
import {
  cleanupOrphanAttachmentsApi,
  deleteCustomNoteTemplateApi,
  deleteNoteAttachmentApi,
  fetchCustomNoteTemplatesApi,
  fetchNoteAttachmentsApi,
  type AttachmentStorageStats,
} from "../../../vault-extras-api";

interface VaultAttachmentsTemplatesTabProps {
  locale: "vi" | "en";
  onVaultMutated: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

export function VaultAttachmentsTemplatesTab({
  locale,
  onVaultMutated,
}: VaultAttachmentsTemplatesTabProps) {
  const isVi = locale === "vi";
  const [attachments, setAttachments] = useState<NoteAttachmentItem[]>([]);
  const [stats, setStats] = useState<AttachmentStorageStats | null>(null);
  const [templates, setTemplates] = useState<CustomNoteTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [attRes, tplRes] = await Promise.all([
        fetchNoteAttachmentsApi({ includeOrphanStatus: true }),
        fetchCustomNoteTemplatesApi(),
      ]);
      setAttachments(attRes.attachments || []);
      setStats(attRes.stats || null);
      setTemplates(tplRes.templates || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCleanOrphans = async () => {
    setCleaning(true);
    setNotice(null);
    try {
      const res = await cleanupOrphanAttachmentsApi();
      setNotice(
        isVi
          ? `Đã chuyển ${res.movedCount} tệp mồ côi (${formatBytes(res.freedBytes)}) vào Thùng rác.`
          : `Moved ${res.movedCount} orphan attachment(s) (${formatBytes(res.freedBytes)}) to Trash.`
      );
      await loadAll();
      onVaultMutated();
    } finally {
      setCleaning(false);
    }
  };

  const handleTrashAttachment = async (id: string) => {
    setBusyId(id);
    try {
      await deleteNoteAttachmentApi(id, false);
      await loadAll();
      onVaultMutated();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    setBusyId(id);
    try {
      await deleteCustomNoteTemplateApi(id);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs" style={{ color: "var(--text-muted)" }}>
        <Loader2 className="h-4 w-4 animate-spin mr-2" />
        <span>{isVi ? "Đang phân tích tệp đính kèm & bản mẫu..." : "Loading attachments & templates..."}</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Storage Summary */}
      <section
        className="rounded-xl border p-4 space-y-3"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <div>
              <h4 className="text-xs font-bold">
                {isVi ? "Tệp đính kèm & Dung lượng" : "Attachments & Storage"}
              </h4>
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {stats
                  ? `${stats.totalCount} ${isVi ? "tệp" : "files"} · ${formatBytes(stats.totalBytes)} · ${stats.orphanCount} ${isVi ? "tệp chưa dùng trong ghi chú nào" : "unreferenced orphan(s)"}`
                  : ""}
              </p>
            </div>
          </div>

          {stats && stats.orphanCount > 0 && (
            <button
              type="button"
              disabled={cleaning}
              onClick={() => void handleCleanOrphans()}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              {cleaning ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>
                {isVi
                  ? `Dọn ${stats.orphanCount} tệp mồ côi vào Thùng rác`
                  : `Move ${stats.orphanCount} orphan(s) to Trash`}
              </span>
            </button>
          )}
        </div>

        {notice && (
          <div
            className="rounded-lg border px-3 py-1.5 text-[11px] font-medium"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            {notice}
          </div>
        )}

        {attachments.length === 0 ? (
          <p className="py-4 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Chưa có tài liệu nào được đính kèm vào ghi chú."
              : "No documents attached to notes yet."}
          </p>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Paperclip className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{att.fileName}</div>
                    <div className="flex items-center gap-1.5 text-[10px]" style={{ color: "var(--text-muted)" }}>
                      <span className="uppercase font-semibold">{att.fileKind}</span>
                      <span>· {formatBytes(att.fileSize)}</span>
                      {att.isOrphan ? (
                        <span style={{ color: "#d97706" }}>
                          · {isVi ? "Chưa gắn vào note" : "Orphan"}
                        </span>
                      ) : (
                        <span>
                          · {att.referencedByNoteCount}{" "}
                          {isVi ? "ghi chú đang dùng" : "note(s)"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === att.id}
                  onClick={() => void handleTrashAttachment(att.id)}
                  className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--danger-soft)] disabled:opacity-50"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--danger)" }}
                  title={isVi ? "Chuyển vào Thùng rác" : "Move to Trash"}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Custom Note Templates */}
      <section
        className="rounded-xl border p-4 space-y-3"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <div>
            <h4 className="text-xs font-bold">
              {isVi ? "Bản mẫu ghi chú tùy chỉnh của bạn" : "Your Custom Note Templates"}
            </h4>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Lưu bất kỳ ghi chú nào thành bản mẫu từ nút 'Chọn mẫu' trên thanh tiêu đề ghi chú."
                : "Save any note as a reusable template from the 'Templates' menu in the note header."}
            </p>
          </div>
        </div>

        {templates.length === 0 ? (
          <p className="py-3 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Chưa có bản mẫu tùy chỉnh nào. Hãy lưu ghi chú yêu thích thành mẫu để tái sử dụng nhanh!"
              : "No custom templates yet. Save your favorite note structure as a template!"}
          </p>
        ) : (
          <div className="space-y-1.5">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{tpl.name}</div>
                  {tpl.description && (
                    <div className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                      {tpl.description}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busyId === tpl.id}
                  onClick={() => void handleDeleteTemplate(tpl.id)}
                  className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--danger-soft)] disabled:opacity-50"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--danger)" }}
                  title={isVi ? "Xóa bản mẫu" : "Delete template"}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
