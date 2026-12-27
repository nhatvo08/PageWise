"use client";

import React from "react";
import { BookmarkPlus, Loader2, Play, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { BUILTIN_PROFILE_PRESETS } from "../appearance-keybindings-types";
import type { SettingsProfileItem } from "../hub-api";

export function BuiltinPresetsGrid({
  isVi,
  busyId,
  onApplyPreset,
}: {
  isVi: boolean;
  busyId: string | null;
  onApplyPreset: (presetId: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      {BUILTIN_PROFILE_PRESETS.map((preset) => {
        const busy = busyId === `preset:${preset.id}`;
        return (
          <button
            key={preset.id}
            type="button"
            disabled={busy}
            onClick={() => onApplyPreset(preset.id)}
            className="rounded-lg border p-3 text-left cursor-pointer hover:bg-[var(--bg-secondary)] transition-colors disabled:opacity-50"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: "var(--accent)" }}>
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>{isVi ? preset.nameVi : preset.nameEn}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {isVi ? preset.descVi : preset.descEn}
            </p>
          </button>
        );
      })}
    </div>
  );
}

export function ProfileCreateForm({
  isVi,
  name,
  description,
  busy,
  onNameChange,
  onDescriptionChange,
  onCreate,
}: {
  isVi: boolean;
  name: string;
  description: string;
  busy: boolean;
  onNameChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onCreate: () => void;
}) {
  return (
    <div
      className="rounded-lg border p-3.5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <input
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        maxLength={80}
        placeholder={isVi ? "VD: Ôn thi nước rút" : "e.g. Exam Crunch"}
        className="rounded-lg border px-3 py-1.5 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      />
      <input
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        maxLength={200}
        placeholder={isVi ? "Mô tả ngắn (tùy chọn)" : "Short description (optional)"}
        className="rounded-lg border px-3 py-1.5 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      />
      <button
        type="button"
        disabled={!name.trim() || busy}
        onClick={onCreate}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
        style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
        <span>{isVi ? "Lưu hiện tại" : "Save current"}</span>
      </button>
    </div>
  );
}

export function ProfileCard({
  profile,
  isVi,
  busy,
  onApply,
  onUpdateSnapshot,
  onDelete,
}: {
  profile: SettingsProfileItem;
  isVi: boolean;
  busy: boolean;
  onApply: () => void;
  onUpdateSnapshot: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="rounded-lg border p-3.5 flex flex-col justify-between gap-2.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: profile.isActive ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold truncate">{profile.name}</span>
          {profile.isActive && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
            >
              {isVi ? "Đang dùng" : "Active"}
            </span>
          )}
        </div>
        {profile.description && (
          <p className="mt-0.5 text-[11px] line-clamp-2" style={{ color: "var(--text-secondary)" }}>
            {profile.description}
          </p>
        )}
        <div className="mt-1 text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
          {Object.keys(profile.settings).length} {isVi ? "khóa cấu hình" : "keys"}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={onApply}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <Play className="h-3 w-3" />
          <span>{isVi ? "Áp dụng" : "Apply"}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onUpdateSnapshot}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] cursor-pointer disabled:opacity-40"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          title={isVi ? "Ghi đè bằng cấu hình hiện tại" : "Overwrite with current settings"}
        >
          <RefreshCw className="h-3 w-3" />
        </button>
        {!profile.isBuiltin && (
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            className="ml-auto rounded-md p-1 cursor-pointer hover:bg-[var(--danger-soft)] disabled:opacity-40"
            style={{ color: "var(--danger)" }}
            title={isVi ? "Xóa profile" : "Delete profile"}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
