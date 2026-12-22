"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookmarkPlus, Check, Loader2, Play, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { BUILTIN_PROFILE_PRESETS } from "../appearance-keybindings-types";
import {
  applySettingsProfileApi,
  createSettingsProfileApi,
  deleteSettingsProfileApi,
  fetchSettingsProfilesApi,
  importSettingsJsonApi,
  updateSettingsProfileApi,
  type SettingsProfileItem,
} from "../hub-api";

export interface SettingsProfilesPanelProps {
  locale: "vi" | "en";
  onApplied: () => Promise<void>;
}

export function SettingsProfilesPanel({
  locale,
  onApplied,
}: SettingsProfilesPanelProps) {
  const isVi = locale === "vi";
  const [profiles, setProfiles] = useState<SettingsProfileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchSettingsProfilesApi();
      setProfiles(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profiles");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusyId("create");
    setError(null);
    setNotice(null);
    try {
      await createSettingsProfileApi({
        name: trimmed,
        description: description.trim(),
      });
      setName("");
      setDescription("");
      await load();
      setNotice(isVi ? "Đã lưu profile cấu hình hiện tại." : "Saved current settings as profile.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create profile");
    } finally {
      setBusyId(null);
    }
  };

  const handleApply = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await applySettingsProfileApi(id);
      await load();
      await onApplied();
      setNotice(
        isVi
          ? `Đã áp dụng profile "${res.profile.name}" (${res.appliedCount} khóa).`
          : `Applied profile "${res.profile.name}" (${res.appliedCount} keys).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply profile");
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateSnapshot = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await updateSettingsProfileApi(id, { captureCurrent: true });
      await load();
      setNotice(isVi ? "Đã cập nhật snapshot từ cấu hình hiện tại." : "Updated profile snapshot.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await deleteSettingsProfileApi(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete profile");
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyPreset = async (presetId: string) => {
    const preset = BUILTIN_PROFILE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setBusyId(`preset:${presetId}`);
    setError(null);
    setNotice(null);
    try {
      const res = await importSettingsJsonApi(preset.settings, "merge");
      await onApplied();
      setNotice(
        isVi
          ? `Đã áp dụng preset "${preset.nameVi}" (${res.appliedCount} khóa).`
          : `Applied preset "${preset.nameEn}" (${res.appliedCount} keys).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply preset");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      className="rounded-xl border p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div>
        <h2 className="text-sm font-semibold">
          {isVi ? "Bộ cấu hình mẫu (Settings Profiles)" : "Settings Profiles"}
        </h2>
        <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
          {isVi
            ? "Chọn nhanh preset có sẵn hoặc lưu snapshot cài đặt hiện tại (không bao gồm API key)."
            : "Apply a built-in workflow preset or save named snapshots of your current settings (secrets excluded)."}
        </p>
      </div>

      {/* Built-in Presets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {BUILTIN_PROFILE_PRESETS.map((preset) => {
          const busy = busyId === `preset:${preset.id}`;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={busy}
              onClick={() => void handleApplyPreset(preset.id)}
              className="rounded-lg border p-3 text-left cursor-pointer hover:bg-[var(--bg-secondary)] transition-colors disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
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

      {/* Create form */}
      <div
        className="rounded-lg border p-3.5 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder={isVi ? "VD: Ôn thi nước rút" : "e.g. Exam Crunch"}
          className="rounded-lg border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
          placeholder={isVi ? "Mô tả ngắn (tùy chọn)" : "Short description (optional)"}
          className="rounded-lg border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <button
          type="button"
          disabled={!name.trim() || busyId === "create"}
          onClick={() => void handleCreate()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {busyId === "create" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <BookmarkPlus className="h-3.5 w-3.5" />
          )}
          <span>{isVi ? "Lưu hiện tại" : "Save current"}</span>
        </button>
      </div>

      {error && (
        <div
          className="rounded-lg border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="rounded-lg border px-3 py-2 text-xs flex items-center gap-1.5"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{isVi ? "Đang tải profiles..." : "Loading profiles..."}</span>
        </div>
      ) : profiles.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi
            ? "Chưa có profile nào. Hãy lưu cấu hình hiện tại để tạo bộ mẫu đầu tiên."
            : "No profiles yet. Save your current settings above to create your first preset."}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {profiles.map((p) => {
            const busy = busyId === p.id;
            return (
              <div
                key={p.id}
                className="rounded-lg border p-3.5 flex flex-col justify-between gap-2.5"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: p.isActive ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold truncate">{p.name}</span>
                    {p.isActive && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {isVi ? "Đang dùng" : "Active"}
                      </span>
                    )}
                  </div>
                  {p.description && (
                    <p
                      className="mt-0.5 text-[11px] line-clamp-2"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {p.description}
                    </p>
                  )}
                  <div
                    className="mt-1 text-[10px] font-mono"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {Object.keys(p.settings).length} {isVi ? "khóa cấu hình" : "keys"}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApply(p.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Play className="h-3 w-3" />
                    <span>{isVi ? "Áp dụng" : "Apply"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleUpdateSnapshot(p.id)}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] cursor-pointer disabled:opacity-40"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    title={isVi ? "Ghi đè bằng cấu hình hiện tại" : "Overwrite with current settings"}
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                  {!p.isBuiltin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(p.id)}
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
          })}
        </div>
      )}
    </section>
  );
}
