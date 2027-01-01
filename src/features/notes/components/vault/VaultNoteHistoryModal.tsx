"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Clock, Loader2, RotateCcw, X } from "lucide-react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { computeLineDiff, summarizeLineDiff } from "../../lib/text-diff";
import {
  createNoteSnapshotApi,
  fetchNoteRevisionsApi,
  restoreNoteRevisionApi,
  type NoteRevisionClientItem,
} from "../../vault-extras-api";

interface VaultNoteHistoryModalProps {
  open: boolean;
  noteId: string;
  noteTitle: string;
  currentContent: string;
  locale: "vi" | "en";
  onClose: () => void;
  onRestored: (restored: { title: string; content: string }) => void;
}

function RevisionTimelineSidebar({
  isVi,
  loading,
  revisions,
  selectedId,
  formatTime,
  onSelect,
}: {
  isVi: boolean;
  loading: boolean;
  revisions: NoteRevisionClientItem[];
  selectedId: string | null;
  formatTime: (ms: number) => string;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      className="sm:w-64 shrink-0 overflow-y-auto border-b sm:border-b-0 sm:border-r p-2 space-y-1"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {loading ? (
        <div
          className="flex items-center justify-center py-8 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          <Loader2 className="h-4 w-4 animate-spin mr-2" />
          <span>{isVi ? "Đang tải..." : "Loading..."}</span>
        </div>
      ) : revisions.length === 0 ? (
        <p className="p-4 text-center text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Chưa có phiên bản cũ nào. Phiên bản sẽ tự động lưu khi bạn sửa ghi chú hoặc tạo mốc lưu thủ công."
            : "No past revisions yet. Revisions are saved automatically on edits or via manual snapshots."}
        </p>
      ) : (
        revisions.map((rev) => {
          const active = rev.id === selectedId;
          return (
            <button
              key={rev.id}
              type="button"
              onClick={() => onSelect(rev.id)}
              className="w-full rounded-xl border px-3 py-2 text-left text-xs cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
              }}
            >
              <div className="font-semibold truncate">
                {rev.changeSummary ||
                  (rev.triggerType === "before_ai_edit"
                    ? isVi
                      ? "Trước khi AI chỉnh sửa"
                      : "Before AI rewrite"
                    : rev.triggerType === "manual_snapshot"
                      ? isVi
                        ? "Mốc lưu thủ công"
                        : "Manual snapshot"
                      : isVi
                        ? "Bản tự động lưu"
                        : "Auto revision")}
              </div>
              <div className="mt-0.5 text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                {formatTime(rev.createdAt)}
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}

function RevisionDiffViewer({
  isVi,
  selected,
  diffLines,
  diffSummary,
  restoring,
  onRestore,
}: {
  isVi: boolean;
  selected: NoteRevisionClientItem | null;
  diffLines: ReturnType<typeof computeLineDiff>;
  diffSummary: ReturnType<typeof summarizeLineDiff>;
  restoring: boolean;
  onRestore: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col min-h-0">
      {selected ? (
        <>
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span style={{ color: "var(--text-secondary)" }}>
              {isVi ? "So sánh bản cũ với hiện tại:" : "Diff vs current note:"}{" "}
              <span className="font-mono text-green-600">+{diffSummary.added}</span>{" "}
              <span className="font-mono text-red-600">-{diffSummary.removed}</span>
            </span>
            <button
              type="button"
              disabled={restoring}
              onClick={onRestore}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {restoring ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span>{isVi ? "Khôi phục phiên bản này" : "Restore this version"}</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 font-mono text-[11.5px] leading-relaxed">
            {diffLines.map((line, i) => (
              <div
                key={i}
                className="px-2 py-0.5 whitespace-pre-wrap"
                style={{
                  backgroundColor:
                    line.kind === "added"
                      ? "rgba(34,197,94,0.12)"
                      : line.kind === "removed"
                        ? "rgba(239,68,68,0.12)"
                        : undefined,
                  color:
                    line.kind === "added"
                      ? "#15803d"
                      : line.kind === "removed"
                        ? "#b91c1c"
                        : "var(--text-secondary)",
                }}
              >
                {line.kind === "added" ? "+ " : line.kind === "removed" ? "- " : "  "}
                {line.text}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div
          className="flex flex-1 items-center justify-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Chọn một phiên bản để xem chi tiết" : "Select a revision to inspect"}
        </div>
      )}
    </div>
  );
}

export function VaultNoteHistoryModal({
  open,
  noteId,
  noteTitle,
  currentContent,
  locale,
  onClose,
  onRestored,
}: VaultNoteHistoryModalProps) {
  const isVi = locale === "vi";
  const [revisions, setRevisions] = useState<NoteRevisionClientItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingSnap, setSavingSnap] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [snapLabel, setSnapLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadRevisions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchNoteRevisionsApi(noteId);
      const list = res.revisions || [];
      setRevisions(list);
      setSelectedId((prev) =>
        prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [noteId]);

  useEffect(() => {
    if (open) void loadRevisions();
  }, [open, loadRevisions]);

  useEscapeKey(open, onClose);

  const selected = useMemo(
    () => revisions.find((r) => r.id === selectedId) ?? null,
    [revisions, selectedId]
  );

  const diffLines = useMemo(
    () => (selected ? computeLineDiff(selected.content, currentContent) : []),
    [selected, currentContent]
  );
  const diffSummary = useMemo(() => summarizeLineDiff(diffLines), [diffLines]);

  if (!open) return null;

  const handleCreateSnapshot = async () => {
    if (savingSnap) return;
    setSavingSnap(true);
    setError(null);
    try {
      await createNoteSnapshotApi(
        noteId,
        snapLabel.trim() || (isVi ? "Mốc lưu thủ công" : "Manual snapshot")
      );
      setSnapLabel("");
      await loadRevisions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Snapshot failed");
    } finally {
      setSavingSnap(false);
    }
  };

  const handleRestore = async () => {
    if (!selected || restoring) return;
    setRestoring(true);
    setError(null);
    try {
      const res = await restoreNoteRevisionApi(noteId, selected.id);
      onRestored({
        title: res.note?.title ?? selected.title,
        content: res.note?.content ?? selected.content,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed");
    } finally {
      setRestoring(false);
    }
  };

  const formatTime = (ms: number) =>
    new Intl.DateTimeFormat(isVi ? "vi-VN" : "en-US", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(ms));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.48)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-4xl h-[80vh] max-h-[700px] flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            <h3 className="truncate text-sm font-bold">
              {isVi ? "Lịch sử phiên bản:" : "Version History:"} {noteTitle || "Untitled"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Manual snapshot bar */}
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5 text-xs shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <input
            value={snapLabel}
            onChange={(e) => setSnapLabel(e.target.value)}
            placeholder={
              isVi
                ? "Ghi chú cho mốc lưu mới (VD: Trước khi chỉnh sửa chương 2)..."
                : "Label for new snapshot (e.g. Before rewriting section 2)..."
            }
            className="flex-1 min-w-[200px] rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <button
            type="button"
            disabled={savingSnap}
            onClick={() => void handleCreateSnapshot()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {savingSnap ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" />
            )}
            <span>{isVi ? "Tạo mốc lưu ngay" : "Save Snapshot"}</span>
          </button>
        </div>

        {error && (
          <div
            className="border-b px-4 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            {error}
          </div>
        )}

        <div className="flex flex-1 min-h-0 flex-col sm:flex-row">
          <RevisionTimelineSidebar
            isVi={isVi}
            loading={loading}
            revisions={revisions}
            selectedId={selectedId}
            formatTime={formatTime}
            onSelect={setSelectedId}
          />
          <RevisionDiffViewer
            isVi={isVi}
            selected={selected}
            diffLines={diffLines}
            diffSummary={diffSummary}
            restoring={restoring}
            onRestore={() => void handleRestore()}
          />
        </div>
      </div>
    </div>
  );
}
