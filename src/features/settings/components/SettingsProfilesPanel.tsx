"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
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
import {
  BuiltinPresetsGrid,
  ProfileCard,
  ProfileCreateForm,
} from "./SettingsProfilesPanelParts";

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

  const runAction = async (
    id: string,
    fallbackErr: string,
    fn: () => Promise<string | null>
  ) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const nextNotice = await fn();
      if (nextNotice) setNotice(nextNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackErr);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    void runAction("create", "Failed to create profile", async () => {
      await createSettingsProfileApi({ name: trimmed, description: description.trim() });
      setName("");
      setDescription("");
      await load();
      return isVi ? "Đã lưu profile cấu hình hiện tại." : "Saved current settings as profile.";
    });
  };

  const handleApply = (id: string) =>
    void runAction(id, "Failed to apply profile", async () => {
      const res = await applySettingsProfileApi(id);
      await load();
      await onApplied();
      return isVi
        ? `Đã áp dụng profile "${res.profile.name}" (${res.appliedCount} khóa).`
        : `Applied profile "${res.profile.name}" (${res.appliedCount} keys).`;
    });

  const handleUpdateSnapshot = (id: string) =>
    void runAction(id, "Failed to update profile", async () => {
      await updateSettingsProfileApi(id, { captureCurrent: true });
      await load();
      return isVi ? "Đã cập nhật snapshot từ cấu hình hiện tại." : "Updated profile snapshot.";
    });

  const handleDelete = (id: string) =>
    void runAction(id, "Failed to delete profile", async () => {
      await deleteSettingsProfileApi(id);
      await load();
      return null;
    });

  const handleApplyPreset = (presetId: string) => {
    const preset = BUILTIN_PROFILE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    void runAction(`preset:${presetId}`, "Failed to apply preset", async () => {
      const res = await importSettingsJsonApi(preset.settings, "merge");
      await onApplied();
      return isVi
        ? `Đã áp dụng preset "${preset.nameVi}" (${res.appliedCount} khóa).`
        : `Applied preset "${preset.nameEn}" (${res.appliedCount} keys).`;
    });
  };

  return (
    <section
      className="rounded-xl border p-5 space-y-4"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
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

      <BuiltinPresetsGrid isVi={isVi} busyId={busyId} onApplyPreset={handleApplyPreset} />

      <ProfileCreateForm
        isVi={isVi}
        name={name}
        description={description}
        busy={busyId === "create"}
        onNameChange={setName}
        onDescriptionChange={setDescription}
        onCreate={handleCreate}
      />

      {error && (
        <div
          className="rounded-lg border px-3 py-2 text-xs"
          style={{ backgroundColor: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="rounded-lg border px-3 py-2 text-xs flex items-center gap-1.5"
          style={{ backgroundColor: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" }}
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
          {profiles.map((p) => (
            <ProfileCard
              key={p.id}
              profile={p}
              isVi={isVi}
              busy={busyId === p.id}
              onApply={() => handleApply(p.id)}
              onUpdateSnapshot={() => handleUpdateSnapshot(p.id)}
              onDelete={() => handleDelete(p.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
