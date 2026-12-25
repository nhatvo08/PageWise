"use client";

import { useEffect, useRef, type ReactNode } from "react";

export interface OfficeContextMenuItem {
  id: string;
  label?: string;
  shortcut?: string;
  icon?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  divider?: boolean;
  onSelect?: () => void;
}

interface OfficeContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: OfficeContextMenuItem[];
  onClose: () => void;
}

export function OfficeContextMenu({ open, x, y, items, onClose }: OfficeContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.max(8, Math.min(x, vw - 220));
  const top = Math.max(8, Math.min(y, vh - Math.min(items.length * 32 + 16, 360)));

  return (
    <div
      ref={ref}
      role="menu"
      style={{ position: "fixed", left, top, zIndex: 80 }}
      className="min-w-48 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] py-1 shadow-xl"
    >
      {items.map(item =>
        item.divider ? (
          <div key={item.id} className="my-1 border-t border-[var(--border-subtle)]" />
        ) : (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              item.onSelect?.();
              onClose();
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-default disabled:opacity-40 ${
              item.danger ? "text-red-500" : "text-[var(--text-primary)]"
            }`}
          >
            <span className="flex items-center gap-2 [&_svg]:size-3.5">
              {item.icon}
              <span>{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="font-mono text-[10px] text-[var(--text-muted)]">{item.shortcut}</span>
            )}
          </button>
        )
      )}
    </div>
  );
}
