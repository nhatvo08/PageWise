"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Keyboard, RotateCcw } from "lucide-react";
import {
  KEYBINDING_CATALOG,
  findKeybindingConflicts,
  getEffectiveKeybindings,
  shortcutFromEvent,
  type KeybindingActionId,
  type KeybindingsMap,
} from "../appearance-keybindings-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface KeybindingsSectionProps {
  locale: "vi" | "en";
  keybindings: KeybindingsMap;
  saveStatus: SaveIndicatorState;
  onChange: (next: KeybindingsMap, immediate?: boolean) => void;
}

export function KeybindingsSection({
  locale,
  keybindings,
  saveStatus,
  onChange,
}: KeybindingsSectionProps) {
  const isVi = locale === "vi";
  const [recordingId, setRecordingId] = useState<KeybindingActionId | null>(null);

  const effective = useMemo(() => getEffectiveKeybindings(keybindings), [keybindings]);
  const conflicts = useMemo(() => findKeybindingConflicts(keybindings), [keybindings]);
  const conflictActionSet = useMemo(() => {
    const s = new Set<KeybindingActionId>();
    for (const c of conflicts) for (const id of c.actionIds) s.add(id);
    return s;
  }, [conflicts]);

  useEffect(() => {
    if (!recordingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingId(null);
        return;
      }
      const nextShortcut = shortcutFromEvent(e);
      if (!nextShortcut) return;
      const def = KEYBINDING_CATALOG.find((k) => k.id === recordingId);
      const next = { ...keybindings };
      if (def && nextShortcut === def.defaultShortcut) {
        delete next[recordingId];
      } else {
        next[recordingId] = nextShortcut;
      }
      onChange(next, true);
      setRecordingId(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingId, keybindings, onChange]);

  const resetOne = (id: KeybindingActionId) => {
    const next = { ...keybindings };
    delete next[id];
    onChange(next, true);
  };

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-4"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Keyboard className="h-5 w-5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
          <div>
            <h2 className="text-base font-semibold">
              {isVi ? "Phím tắt (Keybindings Remapper)" : "Keybindings Remapper"}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Nhấn vào tổ hợp phím rồi bấm phím mới để gán lại (Esc để hủy). Hệ thống tự cảnh báo nếu bị trùng phím."
                : "Click a shortcut badge and press a new key combination to remap (Esc cancels). Conflicts are flagged automatically."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SaveStatusBadge status={saveStatus} />
          {Object.keys(keybindings).length > 0 && (
            <button
              type="button"
              onClick={() => onChange({}, true)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Reset tất cả" : "Reset all"}</span>
            </button>
          )}
        </div>
      </div>

      {conflicts.length > 0 && (
        <div
          className="rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            {isVi ? "Phát hiện xung đột phím tắt: " : "Shortcut conflict detected: "}
            <strong>{conflicts.map((c) => c.shortcut).join(", ")}</strong>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {KEYBINDING_CATALOG.map((item) => {
          const isRecording = recordingId === item.id;
          const isModified = Boolean(keybindings[item.id]);
          const hasConflict = conflictActionSet.has(item.id);
          return (
            <div
              key={item.id}
              className="rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: hasConflict
                  ? "var(--danger)"
                  : isRecording
                    ? "var(--accent)"
                    : "var(--border-subtle)",
              }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">
                    {isVi ? item.labelVi : item.labelEn}
                  </span>
                  {isModified && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      {isVi ? "Đã đổi" : "Custom"}
                    </span>
                  )}
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {isVi ? item.descVi : item.descEn}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRecordingId(isRecording ? null : item.id)}
                  className="rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold cursor-pointer min-w-[96px] text-center"
                  style={{
                    backgroundColor: isRecording ? "var(--accent-soft)" : "var(--bg-elevated)",
                    borderColor: isRecording ? "var(--accent)" : "var(--border-subtle)",
                    color: isRecording ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {isRecording
                    ? isVi ? "Nhấn phím..." : "Press keys..."
                    : effective[item.id]}
                </button>
                {isModified && (
                  <button
                    type="button"
                    onClick={() => resetOne(item.id)}
                    className="rounded-lg border p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
                    style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                    title={isVi ? "Khôi phục mặc định" : "Reset to default"}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
