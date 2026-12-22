"use client";

import { useEffect, useState } from "react";
import { Plus, Table2, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CanvasTableData, JsonCanvasNode } from "@/contracts";

interface CanvasTableEditorProps {
  open: boolean;
  node: JsonCanvasNode | null;
  onSave: (
    nodeId: string,
    tableData: CanvasTableData,
    suggestedSize?: { width: number; height: number }
  ) => void;
  onClose: () => void;
}

export function CanvasTableEditor({
  open,
  node,
  onSave,
  onClose,
}: CanvasTableEditorProps) {
  const { locale } = useApp();
  const [rows, setRows] = useState<string[][]>([]);
  const [colWidths, setColWidths] = useState<number[]>([]);
  const [headerRow, setHeaderRow] = useState(true);

  useEffect(() => {
    if (!open || !node) return;
    const base = node.pwTableData;
    if (base && base.rows.length > 0) {
      setRows(base.rows.map((r) => [...r]));
      setColWidths(
        base.colWidths
          ? [...base.colWidths]
          : base.rows[0].map(() => 120)
      );
      setHeaderRow(Boolean(base.headerRow));
    } else {
      setRows([
        ["Col 1", "Col 2"],
        ["", ""],
      ]);
      setColWidths([140, 140]);
      setHeaderRow(true);
    }
  }, [open, node]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !node) return null;

  const colCount = rows[0]?.length ?? 1;

  const addRow = () => {
    setRows((prev) => [...prev, Array.from({ length: colCount }, () => "")]);
  };

  const addCol = () => {
    setRows((prev) => prev.map((r) => [...r, ""]));
    setColWidths((prev) => [...prev, 120]);
  };

  const removeRow = (ri: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== ri));
  };

  const removeCol = (ci: number) => {
    if (colCount <= 1) return;
    setRows((prev) => prev.map((r) => r.filter((_, i) => i !== ci)));
    setColWidths((prev) => prev.filter((_, i) => i !== ci));
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,80)] flex items-center justify-center bg-black/45 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <Table2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>
              {locale === "vi" ? "Trình sửa Bảng tương tác" : "Interactive Table Editor"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Plus className="h-3 w-3" />
                <span>{locale === "vi" ? "Thêm hàng" : "Add Row"}</span>
              </button>
              <button
                type="button"
                onClick={addCol}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Plus className="h-3 w-3" />
                <span>{locale === "vi" ? "Thêm cột" : "Add Col"}</span>
              </button>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={headerRow}
                onChange={(e) => setHeaderRow(e.target.checked)}
              />
              <span>{locale === "vi" ? "Hàng đầu là tiêu đề" : "Header row"}</span>
            </label>
          </div>

          <div className="max-h-72 overflow-auto rounded-xl border" style={{ borderColor: "var(--border-subtle)" }}>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {Array.from({ length: colCount }).map((_, ci) => (
                    <th
                      key={ci}
                      className="border-b border-r p-1 text-[10px]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-primary)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <input
                          type="number"
                          min={60}
                          max={400}
                          step={10}
                          value={colWidths[ci] ?? 120}
                          onChange={(e) => {
                            const w = Math.max(60, Math.min(400, Number(e.target.value) || 120));
                            setColWidths((prev) => prev.map((x, i) => (i === ci ? w : x)));
                          }}
                          title="Column width (px)"
                          className="w-14 bg-transparent text-center outline-none tabular-nums"
                        />
                        {colCount > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCol(ci)}
                            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                            style={{ color: "var(--danger)" }}
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="w-7 border-b" style={{ borderColor: "var(--border-subtle)" }} />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className="border-b border-r p-0"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor:
                            headerRow && ri === 0 ? "var(--accent-soft)" : undefined,
                        }}
                      >
                        <input
                          value={cell}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r, rIdx) =>
                                rIdx === ri
                                  ? r.map((c, cIdx) =>
                                      cIdx === ci ? e.target.value : c
                                    )
                                  : r
                              )
                            )
                          }
                          className={`w-full bg-transparent px-2 py-1.5 text-[11px] outline-none ${
                            headerRow && ri === 0 ? "font-bold" : ""
                          }`}
                        />
                      </td>
                    ))}
                    <td
                      className="border-b text-center"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(ri)}
                          className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-3 py-1.5 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {locale === "vi" ? "Hủy" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => {
                const desiredW = Math.max(
                  node.width,
                  Math.min(1200, colWidths.reduce((s, w) => s + w, 0) + 28)
                );
                const desiredH = Math.max(
                  node.height,
                  Math.min(900, rows.length * 34 + 28)
                );
                onSave(node.id, { rows, colWidths, headerRow }, {
                  width: Math.round(desiredW),
                  height: Math.round(desiredH),
                });
                onClose();
              }}
              className="rounded-xl px-4 py-1.5 font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {locale === "vi" ? "Lưu bảng" : "Save Table"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
