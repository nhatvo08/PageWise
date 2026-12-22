"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check, ExternalLink, Monitor, MoreHorizontal, PanelRight, Shield,
  ShieldOff, Smartphone, StickyNote, Tablet, Terminal,
} from "lucide-react";
import type { ArtifactToolbarProps } from "./ArtifactToolbar";

export function ArtifactOptions({
  active, tab, locale, mode, strictCsp, viewport, consoleOpen, consoleCount,
  consoleHasError, savedNote, canPinColumn, canSaveToNote, onToggleStrictCsp,
  onChangeViewport, onToggleConsole, onOpenNewTab, onSaveToNote, onTogglePinColumn,
}: ArtifactToolbarProps) {
  const isVi = locale === "vi";
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const isWebSandbox =
    active.kind === "html" || active.kind === "react" || active.kind === "svg";
  const hasMoreItems = isWebSandbox || canSaveToNote || (canPinColumn && Boolean(onTogglePinColumn));

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  if (!hasMoreItems) return null;
  return (
    <div ref={moreRef} className="relative">
      <button
        type="button"
        onClick={() => setMoreOpen((v) => !v)}
        className="relative rounded-lg p-1.5 cursor-pointer opacity-80 hover:opacity-100 hover:bg-[var(--bg-secondary)]"
        style={
          consoleHasError
            ? { color: "var(--danger)" }
            : moreOpen
              ? { backgroundColor: "var(--bg-secondary)", opacity: 1 }
              : undefined
        }
        title={isVi ? "Tùy chọn khác" : "More options"}
      >
        <MoreHorizontal className="h-4 w-4" />
        {(consoleHasError || consoleCount > 0) && (
          <span
            className="absolute right-1 top-1 h-2 w-2 rounded-full"
            style={{
              backgroundColor: consoleHasError
                ? "var(--danger)"
                : "var(--accent)",
            }}
          />
        )}
      </button>

      {moreOpen && (
        <div
          className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-xl border p-1.5 shadow-xl text-xs space-y-1"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          {(active.kind === "html" || active.kind === "react") &&
            tab === "preview" && (
              <div
                className="flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 border-b mb-1"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  {isVi ? "Khung hình" : "Viewport"}
                </span>
                <div className="inline-flex items-center gap-0.5">
                  {(
                    [
                      { id: "desktop", Icon: Monitor, label: "Desktop" },
                      { id: "tablet", Icon: Tablet, label: "Tablet" },
                      { id: "mobile", Icon: Smartphone, label: "Mobile" },
                    ] as const
                  ).map(({ id, Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeViewport(id)}
                      className="rounded p-1 cursor-pointer"
                      style={{
                        backgroundColor:
                          viewport === id
                            ? "var(--accent-soft)"
                            : "transparent",
                        color:
                          viewport === id
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                      title={label}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            )}

          {isWebSandbox && (
            <>
              <button
                type="button"
                onClick={() => {
                  onToggleConsole();
                  setMoreOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
                style={
                  consoleOpen
                    ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" }
                    : undefined
                }
              >
                <span className="inline-flex items-center gap-2">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>{isVi ? "Bảng Console" : "Console"}</span>
                </span>
                {consoleCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-mono"
                    style={{
                      backgroundColor: consoleHasError
                        ? "var(--danger-soft)"
                        : "var(--accent-soft)",
                      color: consoleHasError
                        ? "var(--danger)"
                        : "var(--accent)",
                    }}
                  >
                    {consoleCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenNewTab();
                  setMoreOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{isVi ? "Mở trong tab mới" : "Open in new tab"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleStrictCsp();
                  setMoreOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
              >
                <span className="inline-flex items-center gap-2">
                  {strictCsp ? (
                    <Shield className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  ) : (
                    <ShieldOff className="h-3.5 w-3.5" />
                  )}
                  <span>{isVi ? "Chế độ Strict/Offline" : "Strict/Offline CSP"}</span>
                </span>
                <span
                  className="text-[10px] font-semibold"
                  style={{
                    color: strictCsp ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {strictCsp ? "ON" : "OFF"}
                </span>
              </button>
            </>
          )}

          {canSaveToNote && (
            <button
              type="button"
              onClick={() => {
                onSaveToNote();
                setMoreOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
            >
              {savedNote ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <StickyNote className="h-3.5 w-3.5" />
              )}
              <span>
                {savedNote
                  ? isVi
                    ? "Đã lưu vào Ghi chú"
                    : "Saved to Notes"
                  : isVi
                    ? "Lưu vào Notes Vault"
                    : "Save to Notes Vault"}
              </span>
            </button>
          )}

          {canPinColumn && onTogglePinColumn && (
            <button
              type="button"
              onClick={() => {
                onTogglePinColumn();
                setMoreOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
            >
              <PanelRight className="h-3.5 w-3.5" />
              <span>
                {mode === "pinned"
                  ? isVi
                    ? "Chuyển về cửa sổ rộng"
                    : "Switch to wide overlay"
                  : isVi
                    ? "Ghim thành cột cạnh chat"
                    : "Pin as side column"}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
