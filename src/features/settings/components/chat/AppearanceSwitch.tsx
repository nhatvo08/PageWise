"use client";

import React from "react";

export function MiniSwitch({
  icon,
  label,
  checked,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <span
          className="shrink-0"
          style={{ color: checked ? "var(--accent)" : "var(--text-muted)" }}
        >
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </span>
      <span
        className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors"
        style={{
          backgroundColor: checked ? "var(--accent)" : "var(--border-strong)",
        }}
      >
        <span
          className="inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform"
          style={{ transform: checked ? "translateX(14px)" : "translateX(2px)" }}
        />
      </span>
    </button>
  );
}
