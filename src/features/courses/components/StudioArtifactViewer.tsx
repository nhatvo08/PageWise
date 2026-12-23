"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {StudioTimelineView} from "./StudioTimelineView";
const RichStudioViewer=dynamic(()=>import("./RichStudioViewer"),{ssr:false});
import {MapPin} from "lucide-react";
import {StudioToolbar} from "./StudioToolbar";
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
      <StudioToolbar {...{onBack,setEditing,editing,dirty,saving,handleSave,handleDownloadMd,handleTogglePin,item,onExpandFocus,handleDelete,converting,handleConvert,exporting,handleExportNotes}}/>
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

        {!editing&&item.kind==="timeline"&&Array.isArray(item.payload.events)&&<StudioTimelineView item={item} inspect={onInspectCitation}/>}
        {!editing&&typeof item.payload.code==="string"&&<RichStudioViewer key={item.id} item={item} inspect={onInspectCitation}/>}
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
        ) : item.kind==="timeline"?null:(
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
