"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookPlus,
  Check,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileOutput,
  Loader2,
  MapPin,
  Maximize2,
  Pin,
  Save,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { MindmapDiagramView } from "@/features/mindmap";
import type { CourseStudioItem, CrossDocCitation } from "../schemas";
import { CourseCitationMarkdown } from "./CourseCitationMarkdown";

interface StudioArtifactViewerProps {
  item: CourseStudioItem;
  onBack: () => void;
  onExpandFocus?: () => void;
  onSave: (
    itemId: string,
    updates: { title?: string; contentMarkdown?: string; isPinned?: boolean }
  ) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
  onConvertToSource: (itemId: string) => Promise<void>;
  onExportToNotes: (itemId: string) => Promise<void>;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onAskChat: (prompt: string) => void;
}

export function StudioArtifactViewer({
  item,
  onBack,
  onExpandFocus,
  onSave,
  onDelete,
  onConvertToSource,
  onExportToNotes,
  onInspectCitation,
  onAskChat,
}: StudioArtifactViewerProps) {
  const { locale, t } = useApp();
  const [title, setTitle] = useState(item.title);
  const [content, setContent] = useState(item.contentMarkdown);
  const [editing, setEditing] = useState(
    item.kind === "note" && !item.contentMarkdown.trim()
  );
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setTitle(item.title);
    setContent(item.contentMarkdown);
    setEditing(item.kind === "note" && !item.contentMarkdown.trim());
    setStatusMsg(null);
  }, [item.id, item.kind, item.title, item.contentMarkdown]);

  const dirty = title !== item.title || content !== item.contentMarkdown;
  const mermaidCode =
    item.kind === "mindmap" && typeof item.payload?.mermaidCode === "string"
      ? item.payload.mermaidCode
      : "";

  const handleSave = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      await onSave(item.id, {
        title: title.trim(),
        contentMarkdown: content,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save changes",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePin = async () => {
    setStatusMsg(null);
    try {
      await onSave(item.id, { isPinned: !item.isPinned });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update pin state",
      });
    }
  };

  const handleDelete = async () => {
    setStatusMsg(null);
    try {
      await onDelete(item.id);
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete item",
      });
    }
  };

  const handleConvert = async () => {
    if (converting) return;
    setConverting(true);
    setStatusMsg(null);
    try {
      await onConvertToSource(item.id);
      setStatusMsg({
        type: "success",
        text:
          locale === "vi"
            ? "Đã chuyển thành Nguồn trong môn học — AI RAG có thể trích dẫn ngay!"
            : "Converted into a Course Source — ready for grounded RAG!",
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to convert to source",
      });
    } finally {
      setConverting(false);
    }
  };

  const handleExportNotes = async () => {
    if (exporting) return;
    setExporting(true);
    setStatusMsg(null);
    try {
      await onExportToNotes(item.id);
      setStatusMsg({
        type: "success",
        text:
          locale === "vi"
            ? "Đã lưu bản sao vào Kho Ghi chú (/notes)!"
            : "Saved a copy to your Vault Notes (/notes)!",
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to export to /notes",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadMd = () => {
    const md = [
      `# ${title}`,
      mermaidCode ? `\`\`\`mermaid\n${mermaidCode}\n\`\`\`` : "",
      content,
    ]
      .filter(Boolean)
      .join("\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 50) || "artifact"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-b px-3 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Studio</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {editing ? <Eye className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />}
            <span>
              {editing
                ? locale === "vi"
                  ? "Xem"
                  : "Preview"
                : locale === "vi"
                  ? "Sửa"
                  : "Edit"}
            </span>
          </button>

          {dirty && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              <span>{t("save")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadMd}
            title="Download Markdown"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePin()}
            title="Pin"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{
              color: item.isPinned ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>

          {onExpandFocus && (
            <button
              type="button"
              onClick={onExpandFocus}
              title={t("nbFocusView")}
              className="rounded-lg p-1.5 cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleDelete()}
            title={t("delete")}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--danger)" }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Knowledge Loop Actions Bar */}
      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-3 py-2 text-[11px]"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          disabled={converting}
          onClick={() => void handleConvert()}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
          style={{
            backgroundColor: item.convertedDocumentId
              ? "var(--accent-soft)"
              : "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: item.convertedDocumentId
              ? "var(--accent)"
              : "var(--text-primary)",
          }}
        >
          {converting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : item.convertedDocumentId ? (
            <Check className="h-3 w-3" />
          ) : (
            <BookPlus className="h-3 w-3" />
          )}
          <span>
            {item.convertedDocumentId
              ? t("nbConvertedToSource")
              : t("nbConvertToSource")}
          </span>
        </button>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportNotes()}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
          style={{
            backgroundColor: item.exportedNoteId
              ? "var(--accent-soft)"
              : "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: item.exportedNoteId ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          {exporting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : item.exportedNoteId ? (
            <Check className="h-3 w-3" />
          ) : (
            <FileOutput className="h-3 w-3" />
          )}
          <span>
            {item.exportedNoteId
              ? t("nbExportedToNotes")
              : t("nbExportToNotes")}
          </span>
        </button>

        {item.exportedNoteId && (
          <Link
            href={`/notes?note=${encodeURIComponent(item.exportedNoteId)}`}
            className="inline-flex items-center gap-0.5 font-semibold underline"
            style={{ color: "var(--accent)" }}
          >
            <span>/notes</span>
            <ExternalLink className="h-2.5 w-2.5" />
          </Link>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {statusMsg && (
          <div
            className="rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor:
                statusMsg.type === "error"
                  ? "var(--danger-soft)"
                  : "var(--accent-soft)",
              color:
                statusMsg.type === "error" ? "var(--danger)" : "var(--accent)",
            }}
          >
            {statusMsg.text}
          </div>
        )}

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bg-transparent text-sm font-bold outline-none border-b pb-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {mermaidCode && !editing && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <MindmapDiagramView
              mermaidCode={mermaidCode}
              scopeKey="course"
              scopeLabel={title}
              currentUnit={1}
              repairing={false}
              onAskTutor={(prompt) => onAskChat(prompt)}
            />
          </div>
        )}

        {editing ? (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={16}
            placeholder={
              locale === "vi"
                ? "Viết hoặc chỉnh sửa nội dung Markdown..."
                : "Write or edit Markdown content..."
            }
            className="w-full min-h-[280px] rounded-xl border p-3 text-xs font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
        ) : (
          <CourseCitationMarkdown
            content={content || (mermaidCode ? "" : "_Empty note_")}
            citations={item.citations}
            onInspectCitation={onInspectCitation}
            className="reader-prose text-[13px]"
          />
        )}

        {item.citations.length > 0 && !editing && (
          <div
            className="pt-2 border-t space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[10px] font-semibold uppercase"
              style={{ color: "var(--text-muted)" }}
            >
              {t("nbSources")} ({item.citations.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {item.citations.map((c, idx) => (
                <button
                  key={`${c.documentId}-${c.unitIndex}-${idx}`}
                  type="button"
                  onClick={() => onInspectCitation(c)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <span className="font-bold">[{c.index ?? idx + 1}]</span>
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[180px]">
                    {c.documentTitle} · {c.unitLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
