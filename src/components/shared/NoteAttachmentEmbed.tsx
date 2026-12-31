"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Loader2,
  Maximize2,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import type { NoteAttachmentItem } from "@/contracts";
import { NoteAttachmentPreviewBody } from "./NoteAttachmentPreviewBody";
import {
  ATTACHMENT_KIND_STYLE,
  AttachmentFullscreenModal,
  buildAttachmentMetaSummary,
} from "./NoteAttachmentEmbedParts";

const attachmentCache = new Map<string, NoteAttachmentItem>();

export interface NoteAttachmentEmbedCardProps {
  attachmentId: string;
  fallbackLabel?: string;
  locale: "vi" | "en";
  defaultExpanded?: boolean;
  onOpenDocument?: (docId: string) => void;
  onInsertMarkdown?: (markdown: string) => void;
}

export function NoteAttachmentEmbedCard({
  attachmentId,
  fallbackLabel,
  locale,
  defaultExpanded = false,
  onOpenDocument,
  onInsertMarkdown,
}: NoteAttachmentEmbedCardProps) {
  const isVi = locale === "vi";
  const [attachment, setAttachment] = useState<NoteAttachmentItem | null>(
    () => attachmentCache.get(attachmentId) ?? null
  );
  const [loading, setLoading] = useState(!attachment);
  const [notFound, setNotFound] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [importingLib, setImportingLib] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const cached = attachmentCache.get(attachmentId);
    if (cached) {
      setAttachment(cached);
      setLoading(false);
      setNotFound(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/notes/attachments/${encodeURIComponent(attachmentId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("not found");
        const data = (await res.json()) as { attachment: NoteAttachmentItem };
        if (cancelled) return;
        attachmentCache.set(attachmentId, data.attachment);
        setAttachment(data.attachment);
        setNotFound(false);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attachmentId]);

  const handleImportToLibrary = async () => {
    if (!attachment || importingLib) return;
    if (attachment.linkedDocumentId) {
      onOpenDocument?.(attachment.linkedDocumentId);
      return;
    }
    setImportingLib(true);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/notes/attachments/${encodeURIComponent(attachment.id)}/import-library`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        attachment?: NoteAttachmentItem;
        documentId?: string;
        error?: string;
      };
      if (!res.ok || !data.documentId) throw new Error(data.error || "Import failed");
      if (data.attachment) {
        attachmentCache.set(attachment.id, data.attachment);
        setAttachment(data.attachment);
      }
      setStatusMsg(isVi ? "Đã đưa vào Thư viện!" : "Added to Library!");
      onOpenDocument?.(data.documentId);
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : isVi ? "Không thể đưa vào Thư viện" : "Import failed"
      );
    } finally {
      setImportingLib(false);
    }
  };

  const handleRunAi = async (
    action: "summarize" | "key_points" | "study_table" | "checklist"
  ) => {
    if (!attachment || aiLoading) return;
    setAiMenuOpen(false);
    setAiLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/notes/attachments/${encodeURIComponent(attachment.id)}/ai`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, locale }),
        }
      );
      const data = (await res.json()) as { markdown?: string; error?: string };
      if (!res.ok || !data.markdown) throw new Error(data.error || "AI extraction failed");
      const block = `\n> [!abstract] ${attachment.fileName}\n\n${data.markdown}\n`;
      if (onInsertMarkdown) {
        onInsertMarkdown(block);
        setStatusMsg(isVi ? "Đã chèn kết quả AI vào ghi chú!" : "Inserted AI extract into note!");
      } else {
        await navigator.clipboard?.writeText(data.markdown);
        setStatusMsg(isVi ? "Đã sao chép kết quả AI!" : "Copied AI extract to clipboard!");
      }
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : isVi ? "Lỗi AI trích xuất" : "AI extract error"
      );
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div
        className="my-2.5 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>{fallbackLabel || attachmentId}</span>
      </div>
    );
  }

  if (notFound || !attachment) {
    return (
      <div
        className="my-2.5 flex items-center justify-between rounded-xl border border-dashed px-3.5 py-2.5 text-xs"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-strong)",
          color: "var(--text-muted)",
        }}
      >
        <span>
          📎 {fallbackLabel || attachmentId} (
          {isVi ? "Tệp đang ở Thùng rác hoặc không tồn tại" : "In Trash or missing"})
        </span>
      </div>
    );
  }

  const style = ATTACHMENT_KIND_STYLE[attachment.fileKind] || ATTACHMENT_KIND_STYLE.file;
  const Icon = style.icon;
  const metaParts = buildAttachmentMetaSummary(attachment, isVi);
  const canAiExtract =
    attachment.fileKind !== "image" &&
    attachment.fileKind !== "audio" &&
    attachment.fileKind !== "video";

  return (
    <div
      className="my-3 rounded-xl border overflow-hidden shadow-xs transition-shadow hover:shadow-sm not-prose"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderBottom: expanded ? "1px solid var(--border-subtle)" : undefined,
        }}
      >
        <div
          className="flex min-w-0 flex-1 items-center gap-2.5 cursor-pointer"
          onClick={() => setExpanded((v) => !v)}
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: style.bg, color: style.color }}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                className="truncate text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
                title={attachment.fileName}
              >
                {attachment.fileName}
              </span>
              <span
                className="rounded px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide shrink-0"
                style={{ backgroundColor: style.bg, color: style.color }}
              >
                {style.label}
              </span>
              {attachment.linkedDocumentId && (
                <span
                  className="rounded px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0"
                  style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                >
                  {isVi ? "Thư viện" : "Library"}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px]" style={{ color: "var(--text-muted)" }}>
              {metaParts.map((part, i) => (
                <span key={i}>
                  {i > 0 ? "· " : ""}
                  {part}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canAiExtract && (
            <div className="relative">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => setAiMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
                title={isVi ? "AI trích xuất vào ghi chú" : "AI extract into note"}
              >
                {aiLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                <span className="hidden sm:inline">AI</span>
              </button>
              {aiMenuOpen && (
                <div
                  className="absolute right-0 top-full z-30 mt-1 w-48 rounded-xl border p-1 shadow-lg"
                  style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)" }}
                >
                  {(
                    [
                      { id: "summarize", vi: "Tóm tắt vào ghi chú", en: "Summarize into note" },
                      { id: "key_points", vi: "Trích ý chính", en: "Extract key points" },
                      { id: "study_table", vi: "Tạo bảng tổng hợp", en: "Build summary table" },
                      { id: "checklist", vi: "Tạo checklist ôn tập", en: "Create checklist" },
                    ] as const
                  ).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => void handleRunAi(act.id)}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-[11.5px] cursor-pointer hover:bg-[var(--bg-hover)]"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {isVi ? act.vi : act.en}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={importingLib}
            onClick={() => void handleImportToLibrary()}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-hover)] disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {importingLib ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : attachment.linkedDocumentId ? (
              <ExternalLink className="h-3 w-3" />
            ) : (
              <BookOpen className="h-3 w-3" />
            )}
            <span className="hidden md:inline">
              {attachment.linkedDocumentId
                ? isVi ? "Mở Reader" : "Reader"
                : isVi ? "Vào Thư viện" : "To Library"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            title={isVi ? "Phóng to toàn màn hình" : "Expand fullscreen"}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <a
            href={`${attachment.url}?download=1`}
            download={attachment.fileName}
            className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            title={isVi ? "Tải xuống" : "Download"}
          >
            <Download className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            title={expanded ? (isVi ? "Thu gọn" : "Collapse") : (isVi ? "Xem trực tiếp" : "Expand preview")}
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className="border-t px-3 py-1.5 text-[11px] font-medium"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          {statusMsg}
        </div>
      )}

      {!expanded && attachment.metadata?.previewExcerpt && (
        <div
          className="border-t px-3.5 py-2 text-[11.5px] leading-relaxed line-clamp-2 cursor-pointer hover:bg-[var(--bg-hover)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          onClick={() => setExpanded(true)}
        >
          {attachment.metadata.previewExcerpt}
        </div>
      )}

      {expanded && <NoteAttachmentPreviewBody attachment={attachment} locale={locale} />}

      {fullscreenOpen && (
        <AttachmentFullscreenModal
          attachment={attachment}
          locale={locale}
          onClose={() => setFullscreenOpen(false)}
        />
      )}
    </div>
  );
}

export interface NoteAttachmentEmbedProps {
  attachmentId: string;
  fallbackLabel?: string;
  onOpenDocument?: (docId: string) => void;
  onInsertMarkdown?: (markdown: string) => void;
}

export function NoteAttachmentEmbed(props: NoteAttachmentEmbedProps) {
  const { locale } = useApp();
  const defaultView = usePreferences().knowledgeWorkspaceSettings.vaultAttachmentDefaultView;
  return (
    <NoteAttachmentEmbedCard
      {...props}
      locale={locale}
      defaultExpanded={defaultView === "expanded"}
    />
  );
}
