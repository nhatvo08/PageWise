"use client";

import React from "react";
import Link from "next/link";
import { X, Sparkles, Pin, PinOff, Minus, Settings, GripHorizontal } from "lucide-react";
import type { TextSelectionInfo } from "./types";
import type { QuickCardAction } from "./SelectionQuickCard";

interface SelectionCardHeaderProps {
  startDrag: (e: React.PointerEvent<HTMLElement>) => void;
  tabs: { key: QuickCardAction; label: string; icon: typeof Sparkles; }[];
  effectiveAction: QuickCardAction;
  setTabOverride: React.Dispatch<React.SetStateAction<{ selection: TextSelectionInfo | null; action: QuickCardAction | null; tab: QuickCardAction; } | null>>;
  selection: TextSelectionInfo;
  action: QuickCardAction | null;
  onTogglePin: (() => void) | undefined;
  pinned: boolean;
  locale: "vi" | "en";
  setMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
}

export function SelectionCardHeader({
  startDrag, tabs, effectiveAction, setTabOverride, selection, action, onTogglePin, pinned,
  locale, setMinimized, onClose,
}: SelectionCardHeaderProps) {
  return (
    <div
      onPointerDown={startDrag}
      className="flex items-center justify-between gap-1 border-b px-2 py-1.5 shrink-0 cursor-grab active:cursor-grabbing select-none"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1 overflow-x-auto min-w-0">
        <GripHorizontal
          className="h-3.5 w-3.5 shrink-0 opacity-50"
          style={{ color: "var(--text-muted)" }}
        />
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = effectiveAction === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                setTabOverride({ selection, action, tab: tab.key })
              }
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="h-3 w-3" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {onTogglePin && (
          <button
            type="button"
            onClick={onTogglePin}
            className="rounded-md p-1 cursor-pointer hover:opacity-75"
            style={{
              color: pinned ? "var(--accent)" : "var(--text-muted)",
              backgroundColor: pinned ? "var(--accent-soft)" : "transparent",
            }}
            title={
              pinned
                ? locale === "vi"
                  ? "Bỏ ghim thẻ"
                  : "Unpin card"
                : locale === "vi"
                  ? "Ghim thẻ (bôi đen mới sẽ mở thẻ khác)"
                  : "Pin card (new selection opens another card)"
            }
          >
            {pinned ? (
              <PinOff className="h-3.5 w-3.5" />
            ) : (
              <Pin className="h-3.5 w-3.5" />
            )}
          </button>
        )}
        <Link
          href="/settings?tab=quick-ai"
          className="rounded-md p-1 hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
          title={
            locale === "vi" ? "Cài đặt AI Bôi đen" : "Quick AI Settings"
          }
        >
          <Settings className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          className="rounded-md p-1 cursor-pointer hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
          title={locale === "vi" ? "Thu gọn" : "Minimize"}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 cursor-pointer hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
          title={locale === "vi" ? "Đóng" : "Close"}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
