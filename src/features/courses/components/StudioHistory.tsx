"use client";

import {studioLabel} from "../labels";
import {
  BookMarked, FileSpreadsheet, FileText, Headphones, HelpCircle, Loader2, Network, Pin,
  StickyNote,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseStudioItem, CourseStudioItemKind } from "../schemas";
import type { StudioViewMode } from "./CourseStudioPane";

export function kindIcon(kind: CourseStudioItemKind) {
  const cls = "h-3.5 w-3.5 shrink-0";
  switch (kind) {
    case "study_guide":
      return <BookMarked className={cls} />;
    case "briefing":
      return <FileText className={cls} />;
    case "faq":
      return <HelpCircle className={cls} />;
    case "comparison":
      return <FileSpreadsheet className={cls} />;
    case "mindmap":
      return <Network className={cls} />;
    case "audio":
      return <Headphones className={cls} />;
    default:
      return <StickyNote className={cls} />;
  }
}

interface StudioHistoryProps {
  t: ReturnType<typeof useApp>["t"];
  items: CourseStudioItem[];
  loadingItems: boolean;
  onChangeView: (mode: StudioViewMode) => void;
  locale: "vi" | "en";
}

export function StudioHistory({ t, items, loadingItems, onChangeView, locale }: StudioHistoryProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span
          className="text-[11px] font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-muted)" }}
        >
          {t("nbStudioSavedTitle")} ({items.length})
        </span>
      </div>

      {loadingItems ? (
        <div className="py-8 flex justify-center">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div
          className="rounded-xl border border-dashed p-4 text-center text-[11px] leading-relaxed"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          {t("nbStudioEmpty")}
        </div>
      ) : (
        <div className="space-y-1.5">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView({ type: "item", itemId: item.id })}
              className="flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span
                className="mt-0.5 rounded-lg p-1.5"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {kindIcon(item.kind)}
              </span>
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center gap-1">
                  {item.isPinned && (
                    <Pin
                      className="h-3 w-3 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                  )}
                  <span className="text-xs font-semibold truncate">
                    {item.title}
                  </span>
                </div>
                <div
                  className="flex items-center gap-2 text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span className="uppercase">{studioLabel(item.kind,t)}</span>
                  <span>·</span>
                  <span>
                    {new Date(item.updatedAt).toLocaleDateString(locale)}
                  </span>
                  {item.convertedDocumentId && (
                    <span style={{ color: "var(--accent)" }}>
                      • Source
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
