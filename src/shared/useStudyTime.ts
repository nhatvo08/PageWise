"use client";

import { useEffect } from "react";

// Only the focused surface contributes. Keep a reading grace period between interactions.
export function useStudyTime(documentId?: string) {
  useEffect(() => {
    if (!documentId) return;
    const focused = () => !document.hidden && document.hasFocus();
    let start: number | null = focused() ? Date.now() : null;
    let lastActivity = Date.now();
    let remainder = 0;

    function flush() {
      const now = Date.now();
      if (start !== null) {
        remainder += Math.max(0, Math.min(now, lastActivity + 180_000) - start);
      }
      start = focused() ? now : null;
      const deltaSeconds = Math.min(300, Math.floor(remainder / 1000));
      if (!deltaSeconds) return;
      remainder -= deltaSeconds * 1000;
      void fetch("/api/reading-logs", {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, deltaSeconds, unitsRead: 0 }),
      }).then(res => {
        if (res.ok) window.dispatchEvent(new Event("pagewise-study-logged"));
      }).catch(() => {});
    }
    function activity() {
      const now = Date.now();
      if (!focused()) return;
      if (start !== null && now - lastActivity > 180_000) {
        remainder += Math.max(0, lastActivity + 180_000 - start);
        start = now;
      } else if (start === null) {
        start = now;
      }
      lastActivity = now;
    }
    function pause() { flush(); start = null; }
    function visibility() { if (document.hidden) pause(); else activity(); }

    const timer = window.setInterval(flush, 30_000);
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "focus", "pageshow"];
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    return () => {
      clearInterval(timer);
      for (const event of events) window.removeEventListener(event, activity);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      pause();
    };
  }, [documentId]);
}
