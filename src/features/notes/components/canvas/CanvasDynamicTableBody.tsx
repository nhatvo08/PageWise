"use client";

import { useRef, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";

interface CanvasDynamicTableBodyProps {
  node: JsonCanvasNode;
  title: string;
  rawTitle?: string;
  rows: string[];
  rawRows?: string[];
  textColor?: string;
  strokeColor: string;
  fontSize: number;
  isLocked: boolean;
  isEditing: boolean;
  onUpdateNode: (patch: Partial<JsonCanvasNode>, recordHistory?: boolean) => void;
}

function togglePrefix(row: string, prefix: "PK" | "FK"): string {
  const trimmed = row.trimStart();
  const re = new RegExp(`^${prefix}\\s+`);
  if (re.test(trimmed)) return trimmed.replace(re, "");
  const clean = trimmed.replace(/^(PK|FK)\s+/, "");
  return `${prefix}  ${clean}`;
}

export function CanvasDynamicTableBody({
  node,
  title,
  rawTitle,
  rows,
  rawRows,
  textColor,
  strokeColor,
  fontSize,
  isLocked,
  isEditing,
  onUpdateNode,
}: CanvasDynamicTableBodyProps) {
  const { t } = useApp();
  const [editingRowIdx, setEditingRowIdx] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const titleDoneRef = useRef(false);
  const rowDoneRef = useRef(false);

  const sourceRows = rawRows ?? rows;
  const sourceTitle = rawTitle ?? title;
  const isErd = node.pwShape === "erd_table" || node.pwShape === "erd_entity";

  const updateRow = (idx: number, value: string) => {
    const next = [...sourceRows];
    next[idx] = value;
    onUpdateNode({ pwTableRows: next }, true);
  };

  const addRow = (value: string) => {
    onUpdateNode({ pwTableRows: [...sourceRows, value] }, true);
  };

  const deleteRow = (idx: number) => {
    onUpdateNode({ pwTableRows: sourceRows.filter((_, i) => i !== idx) }, true);
  };

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden text-left"
      style={{ color: textColor }}
    >
      {/* Header / Title */}
      <div
        className="border-b px-2.5 py-1.5 text-center font-bold whitespace-pre-line shrink-0"
        style={{
          borderColor: strokeColor,
          fontSize,
          backgroundColor: "rgba(99, 102, 241, 0.08)",
        }}
        onDoubleClick={(e) => {
          if (isLocked) return;
          e.stopPropagation();
          titleDoneRef.current = false;
          setEditingTitle(true);
        }}
      >
        {editingTitle ? (
          <input
            autoFocus
            defaultValue={sourceTitle}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                titleDoneRef.current = true;
                onUpdateNode({ text: (e.target as HTMLInputElement).value }, true);
                setEditingTitle(false);
              } else if (e.key === "Escape") {
                titleDoneRef.current = true;
                setEditingTitle(false);
              }
            }}
            onBlur={(e) => {
              if (titleDoneRef.current) return;
              titleDoneRef.current = true;
              onUpdateNode({ text: e.target.value }, true);
              setEditingTitle(false);
            }}
            className="w-full bg-transparent text-center font-bold outline-none"
            style={{ fontSize, color: textColor }}
          />
        ) : (
          title || "Entity"
        )}
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto px-1.5 py-1 font-mono space-y-0.5">
        {rows.map((row, idx) =>
          row.trim() === "---" ? (
            <div
              key={idx}
              className="group/row relative my-1 flex items-center"
            >
              <div
                className="w-full border-t"
                style={{ borderColor: strokeColor, opacity: 0.6 }}
              />
              {!isLocked && (isEditing || editingRowIdx === idx) && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteRow(idx);
                  }}
                  className="ml-1 rounded p-0.5 text-red-500 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          ) : editingRowIdx === idx && !isLocked ? (
            <input
              key={idx}
              autoFocus
              defaultValue={sourceRows[idx] ?? row}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  rowDoneRef.current = true;
                  updateRow(idx, (e.target as HTMLInputElement).value);
                  setEditingRowIdx(null);
                } else if (e.key === "Escape") {
                  rowDoneRef.current = true;
                  setEditingRowIdx(null);
                }
              }}
              onBlur={(e) => {
                if (rowDoneRef.current) return;
                rowDoneRef.current = true;
                updateRow(idx, e.target.value);
                setEditingRowIdx(null);
              }}
              className="w-full rounded bg-black/5 px-1.5 py-0.5 font-mono outline-none"
              style={{ fontSize: Math.max(10, fontSize - 2), color: textColor }}
            />
          ) : (
            <div
              key={idx}
              onDoubleClick={(e) => {
                if (isLocked) return;
                e.stopPropagation();
                rowDoneRef.current = false;
                setEditingRowIdx(idx);
              }}
              className="group/row flex items-center justify-between gap-1 rounded px-1 py-0.5 hover:bg-black/5"
              style={{ fontSize: Math.max(10, fontSize - 2) }}
            >
              <span className="truncate leading-snug flex-1">{row}</span>
              {!isLocked && (
                <div className="hidden group-hover/row:flex items-center gap-0.5 shrink-0">
                  {isErd && (
                    <>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateRow(idx, togglePrefix(sourceRows[idx] ?? row, "PK"));
                        }}
                        className="rounded px-1 text-[8px] font-bold bg-amber-500/20 text-amber-700 cursor-pointer"
                        title="Toggle Primary Key"
                      >
                        PK
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateRow(idx, togglePrefix(sourceRows[idx] ?? row, "FK"));
                        }}
                        className="rounded px-1 text-[8px] font-bold bg-blue-500/20 text-blue-700 cursor-pointer"
                        title="Toggle Foreign Key"
                      >
                        FK
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteRow(idx);
                    }}
                    className="rounded p-0.5 text-red-500/80 hover:text-red-600 cursor-pointer"
                    title="Delete row"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* Quick Add Row / Divider bar (visible on hover or edit) */}
      {!isLocked && (
        <div
          className={`flex items-center justify-center gap-1.5 border-t px-1 py-0.5 text-[9px] shrink-0 transition-opacity ${
            isEditing ? "opacity-100" : "opacity-0 group-hover/node:opacity-90"
          }`}
          style={{ borderColor: strokeColor }}
        >
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              addRow(isErd ? "    column: text" : "+ method(): void");
            }}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-black/10 cursor-pointer"
          >
            <Plus className="h-2.5 w-2.5" />
            <span>{t("canvasAddRow")}</span>
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              addRow("---");
            }}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-black/10 cursor-pointer"
          >
            <Minus className="h-2.5 w-2.5" />
            <span>{t("canvasAddSeparator")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
