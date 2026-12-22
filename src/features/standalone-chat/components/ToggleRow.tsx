"use client";

import React from "react";

export function ToggleRow({
  icon,
  label,
  badge,
  active,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-secondary)]"
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span
          className="shrink-0"
          style={{ color: active ? "var(--accent)" : "var(--text-secondary)" }}
        >
          {icon}
        </span>
        <span className="min-w-0">
          <span
            className="block text-xs font-medium truncate"
            style={{ color: "var(--text-primary)" }}
          >
            {label}
          </span>
          {badge && (
            <span
              className="block text-[10px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {badge}
            </span>
          )}
        </span>
      </span>

      <span
        className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors"
        style={{
          backgroundColor: active ? "var(--accent)" : "var(--border-strong)",
        }}
      >
        <span
          className="inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform"
          style={{
            transform: active ? "translateX(14px)" : "translateX(2px)",
          }}
        />
      </span>
    </button>
  );
}
