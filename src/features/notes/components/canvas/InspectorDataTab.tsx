"use client";

import { useState } from "react";
import { ArrowRightLeft, Eye, EyeOff, FolderTree, Table2, Tag } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasDiagramSettings, JsonCanvasData, JsonCanvasNode } from "@/contracts";
import { collectCanvasTags, countCanvasTags } from "./engine/tags";

interface InspectorDataTabProps {
  data: JsonCanvasData;
  selectedNodes: JsonCanvasNode[];
  diagram?: CanvasDiagramSettings;
  onToggleTagHidden: (tag: string) => void;
  onSelectNode: (nodeId: string) => void;
  onOpenMetadataModal: () => void;
  onOpenTableEditor?: () => void;
  onUpdateDiagram: (patch: Partial<CanvasDiagramSettings>) => void;
  onReplaceAllText: (find: string, replace: string, caseSensitive?: boolean) => number;
}

export function InspectorDataTab({
  data,
  selectedNodes,
  diagram,
  onToggleTagHidden,
  onSelectNode,
  onOpenMetadataModal,
  onOpenTableEditor,
  onUpdateDiagram,
  onReplaceAllText,
}: InspectorDataTabProps) {
  const { locale } = useApp();
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [replaceCount, setReplaceCount] = useState<number | null>(null);

  const tags = collectCanvasTags(data);
  const tagCounts = countCanvasTags(data);
  const hiddenSet = new Set(data.pwHiddenTags ?? []);

  return (
    <div className="space-y-3">
      {/* Edit Data (Ctrl+M) */}
      <button
        type="button"
        disabled={selectedNodes.length !== 1}
        onClick={onOpenMetadataModal}
        className="w-full rounded-xl border px-3 py-1.5 text-[11px] font-semibold hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
        style={{
          borderColor: "var(--accent)",
          color: "var(--accent)",
        }}
      >
        {locale === "vi"
          ? "Sửa Data / Tags / Link (Ctrl+M)"
          : "Edit Data / Tags / Link (Ctrl+M)"}
      </button>

      {/* Edit Rich Table (when a table node is selected) */}
      {selectedNodes.length === 1 && selectedNodes[0].pwTableData && onOpenTableEditor && (
        <button
          type="button"
          onClick={onOpenTableEditor}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          <Table2 className="h-3.5 w-3.5" />
          <span>{locale === "vi" ? "Chỉnh sửa bảng (Table)" : "Edit Table"}</span>
        </button>
      )}

      {/* Diagram-wide Engine Options: Line Jumps & Adaptive Colors */}
      <div
        className="space-y-1.5 rounded-xl border p-2"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-primary)",
        }}
      >
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold uppercase" style={{ color: "var(--text-muted)" }}>
            {locale === "vi" ? "Nhảy dây (Line Jumps)" : "Line Jumps"}
          </span>
          <select
            value={diagram?.lineJumps ?? "none"}
            onChange={(e) =>
              onUpdateDiagram({
                lineJumps: e.target.value as CanvasDiagramSettings["lineJumps"],
              })
            }
            className="rounded border px-1 py-0.5 text-[10px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="none">None</option>
            <option value="arc">Arc</option>
            <option value="gap">Gap</option>
          </select>
        </div>
        <label className="flex items-center justify-between text-[11px] cursor-pointer">
          <span>
            {locale === "vi"
              ? "Màu thích nghi (Adaptive Dark)"
              : "Adaptive Dark Colors"}
          </span>
          <input
            type="checkbox"
            checked={Boolean(diagram?.adaptiveColors ?? data.pwAdaptiveColors)}
            onChange={(e) =>
              onUpdateDiagram({ adaptiveColors: e.target.checked })
            }
          />
        </label>
      </div>

      {/* Tags Visibility Filter */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          <Tag className="h-3 w-3" />
          <span>{locale === "vi" ? `Lọc theo Tags (${tags.length})` : `Tag Filter (${tags.length})`}</span>
        </div>
        {tags.length === 0 ? (
          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            {locale === "vi"
              ? "Chưa có tag. Chọn 1 node và bấm Ctrl+M để gắn tag."
              : "No tags yet. Select a node and press Ctrl+M."}
          </p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {tags.map((tag) => {
              const hidden = hiddenSet.has(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onToggleTagHidden(tag)}
                  className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                  style={{
                    borderColor: hidden ? "var(--border-subtle)" : "var(--accent)",
                    backgroundColor: hidden ? "transparent" : "var(--accent-soft)",
                    color: hidden ? "var(--text-muted)" : "var(--accent)",
                    opacity: hidden ? 0.6 : 1,
                  }}
                >
                  {hidden ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                  <span>
                    {tag} ({tagCounts.get(tag) ?? 0})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Find & Replace */}
      <div
        className="space-y-1.5 border-t pt-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          <ArrowRightLeft className="h-3 w-3" />
          <span>{locale === "vi" ? "Tìm & Thay thế" : "Find & Replace"}</span>
        </div>
        <input
          value={findText}
          onChange={(e) => setFindText(e.target.value)}
          placeholder={locale === "vi" ? "Tìm..." : "Find..."}
          className="w-full rounded-lg border px-2 py-1 text-[11px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <input
          value={replaceText}
          onChange={(e) => setReplaceText(e.target.value)}
          placeholder={locale === "vi" ? "Thay bằng..." : "Replace with..."}
          className="w-full rounded-lg border px-2 py-1 text-[11px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1 text-[10px] cursor-pointer" style={{ color: "var(--text-muted)" }}>
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(e) => setCaseSensitive(e.target.checked)}
            />
            <span>{locale === "vi" ? "Phân biệt hoa/thường" : "Match case"}</span>
          </label>
          <button
            type="button"
            disabled={!findText.trim()}
            onClick={() =>
              setReplaceCount(onReplaceAllText(findText, replaceText, caseSensitive))
            }
            className="rounded-lg px-2.5 py-1 text-[10px] font-semibold text-white cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: "var(--accent)" }}
          >
            {locale === "vi" ? "Thay tất cả" : "Replace All"}
          </button>
        </div>
        {replaceCount !== null && (
          <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            {locale === "vi"
              ? `Đã thay ${replaceCount} mục`
              : `Replaced ${replaceCount}`}
          </span>
        )}
      </div>

      {/* Object Outline Tree */}
      <div
        className="space-y-1 border-t pt-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
          <FolderTree className="h-3 w-3" />
          <span>{locale === "vi" ? `Cây đối tượng (${data.nodes.length})` : `Outline (${data.nodes.length})`}</span>
        </div>
        <div className="max-h-40 overflow-y-auto space-y-0.5">
          {data.nodes.map((n) => {
            const label =
              (n.label || n.text || n.file || n.pwShape || n.type)
                .split(/\r?\n/)[0]
                .replace(/^#+\s*/, "")
                .slice(0, 28) || n.id;
            const active = selectedNodes.some((s) => s.id === n.id);
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNode(n.id)}
                className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[10.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                  paddingLeft: n.pwParentId ? 18 : 8,
                }}
              >
                <span className="truncate">
                  {n.pwLocked ? "🔒 " : ""}
                  {n.pwHidden ? "🚫 " : ""}
                  {label}
                </span>
                <span className="text-[9px] opacity-55">{n.pwShape || n.type}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
