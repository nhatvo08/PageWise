"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function ExpandedPreviewDialog({ label, onDismiss, children }: {
  label: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // Keep reader containment and typography out of the browser's modal layer.
  return createPortal(
    <dialog
      ref={ref}
      aria-label={label}
      data-pw-no-decorate="true"
      className="fixed inset-0 m-auto h-[94dvh] max-h-[880px] w-[96vw] max-w-[1200px] overflow-hidden overscroll-none rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-0 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs lg:h-[84dvh] lg:w-[86vw]"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      {children}
    </dialog>,
    document.body
  );
}
