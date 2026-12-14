"use client";

import { useState } from "react";
import {
  Bold,
  Italic,
  Heading2,
  List,
  CheckSquare,
  Quote,
  Code,
  Sigma,
  MapPin,
  ChevronDown,
  Edit3,
  Eye,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";

interface NoteFormattingToolbarProps {
  mode: "write" | "preview";
  onModeChange: (mode: "write" | "preview") => void;
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  onInsertAtCursor: (before: string, after?: string, placeholder?: string) => void;
}

export function NoteFormattingToolbar({
  mode,
  onModeChange,
  units,
  currentUnit,
  currentUnitLabel,
  onInsertAtCursor,
}: NoteFormattingToolbarProps) {
  const { t, locale } = useApp();
  const [showCitePicker, setShowCitePicker] = useState(false);
  const [citeSearch, setCiteSearch] = useState("");

  const tools = [
    { icon: Bold, title: "Bold", run: () => onInsertAtCursor("**", "**", "text") },
    { icon: Italic, title: "Italic", run: () => onInsertAtCursor("*", "*", "text") },
    { icon: Heading2, title: "Heading", run: () => onInsertAtCursor("\n## ", "", "Heading") },
    { icon: List, title: "Bullet list", run: () => onInsertAtCursor("\n- ", "", "item") },
    { icon: CheckSquare, title: "Checklist", run: () => onInsertAtCursor("\n- [ ] ", "", "task") },
    { icon: Quote, title: "Quote", run: () => onInsertAtCursor("\n> ", "", "quote") },
    { icon: Code, title: "Code", run: () => onInsertAtCursor("`", "`", "code") },
    { icon: Sigma, title: "LaTeX Math", run: () => onInsertAtCursor("$", "$", "x^2") },
  ];

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.title}
              type="button"
              onClick={tool.run}
              className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
              style={{ color: "var(--text-secondary)" }}
              title={tool.title}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}

        <div className="relative ml-1 inline-flex items-center">
          <button
            type="button"
            onClick={() =>
              onInsertAtCursor(
                ` [[unit:${currentUnit}|${currentUnitLabel}]] `,
                "",
                ""
              )
            }
            className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 ${
              units.length > 1 ? "rounded-l-md border-r-0" : "rounded-md"
            }`}
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
            title={`${t("insertUnitCitation")}: ${currentUnitLabel}`}
          >
            <MapPin className="h-3 w-3" />
            <span className="hidden sm:inline">{t("insertUnitCitation")}</span>
          </button>

          {units.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setShowCitePicker((v) => !v);
                setCiteSearch("");
              }}
              className="inline-flex items-center rounded-r-md border px-1 py-1 text-[11px] cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
              title={
                locale === "vi"
                  ? "Chọn trang/mục bất kỳ để chèn liên kết"
                  : "Pick any page/section to cite"
              }
            >
              <ChevronDown className="h-3 w-3" />
            </button>
          )}

          {showCitePicker && units.length > 1 && (
            <div
              className="absolute left-0 top-full z-40 mt-1 w-64 rounded-xl border p-2 shadow-xl space-y-1.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
              }}
            >
              <input
                type="text"
                autoFocus
                value={citeSearch}
                onChange={(e) => setCiteSearch(e.target.value)}
                placeholder={
                  locale === "vi"
                    ? "Tìm trang/mục để chèn..."
                    : "Search section to cite..."
                }
                className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <div className="max-h-48 overflow-y-auto space-y-0.5">
                {units
                  .filter((u) => {
                    const q = citeSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      u.displayLabel.toLowerCase().includes(q) ||
                      String(u.unitIndex) === q
                    );
                  })
                  .map((u) => (
                    <button
                      key={u.unitIndex}
                      type="button"
                      onClick={() => {
                        onInsertAtCursor(
                          ` [[unit:${u.unitIndex}|${u.displayLabel}]] `,
                          "",
                          ""
                        );
                        setShowCitePicker(false);
                      }}
                      className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
                    >
                      <span
                        className="rounded px-1 text-[10px] font-mono shrink-0"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {u.unitIndex}
                      </span>
                      <span className="truncate">
                        {u.heading || u.shortLabel}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        className="flex rounded-lg border p-0.5 text-[11px]"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => onModeChange("write")}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer"
          style={{
            backgroundColor:
              mode === "write" ? "var(--accent-soft)" : "transparent",
            color:
              mode === "write" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Edit3 className="h-3 w-3" />
          <span>{t("editorWrite")}</span>
        </button>
        <button
          type="button"
          onClick={() => onModeChange("preview")}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer"
          style={{
            backgroundColor:
              mode === "preview" ? "var(--accent-soft)" : "transparent",
            color:
              mode === "preview" ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Eye className="h-3 w-3" />
          <span>{t("editorPreview")}</span>
        </button>
      </div>
    </div>
  );
}
