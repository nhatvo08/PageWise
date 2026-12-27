"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

interface CanvasModalDialogProps {
  onClose: () => void;
  icon: ReactNode;
  title: string;
  titleClassName?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function CanvasModalDialog({
  onClose,
  icon,
  title,
  titleClassName = "text-sm font-bold",
  maxWidthClass = "max-w-2xl",
  children,
}: CanvasModalDialogProps) {
  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,80)] flex items-center justify-center bg-black/45 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex w-full ${maxWidthClass} flex-col overflow-hidden rounded-2xl border shadow-2xl`}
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
          <div className={`flex items-center gap-2 ${titleClassName}`}>
            {icon}
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
