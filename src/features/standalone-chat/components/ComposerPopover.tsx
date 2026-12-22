"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

// The new-chat composer sits halfway down a scrollable pane, while a conversation
// pins it to the bottom. Measure from the actual anchor in either layout.
export function ComposerPopover({ className, children, maxHeight = 440 }: {
  className: string;
  children: ReactNode;
  maxHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const viewport = menu.closest("[data-composer-viewport]");
    const update = () => {
      const anchor = menu.offsetParent?.getBoundingClientRect();
      if (!anchor) return;
      const bounds = viewport?.getBoundingClientRect();
      const above = anchor.top - (bounds?.top ?? 0);
      const below = (bounds?.bottom ?? window.innerHeight) - anchor.bottom;
      const down = above < 200 && below > above;
      menu.style.top = down ? "calc(100% + 8px)" : "auto";
      menu.style.bottom = down ? "auto" : "calc(100% + 8px)";
      menu.style.maxHeight = Math.min(maxHeight, Math.max(0, (down ? below : above) - 16)) + "px";
    };
    update();
    const observer = new ResizeObserver(update);
    if (viewport) observer.observe(viewport);
    if (menu.offsetParent) observer.observe(menu.offsetParent);
    viewport?.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [maxHeight]);
  return (
    <div ref={ref}
      className={`absolute left-0 z-40 max-w-full overflow-y-auto overscroll-contain rounded-2xl border shadow-xl ${className}`}
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      {children}
    </div>
  );
}
