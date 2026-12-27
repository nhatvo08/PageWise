"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import {
  fetchSettingsJsonApi,
  importSettingsJsonApi,
  resetSettingsKeysApi,
} from "../hub-api";
import { SettingsProfilesPanel } from "./SettingsProfilesPanel";
import {
  SettingsJsonConfirmDialogs,
  SettingsJsonFooter,
  SettingsJsonHeader,
  SettingsJsonToolbar,
  unwrapSettingsPayload,
} from "./SettingsJsonEditorSectionParts";

export interface SettingsJsonEditorSectionProps {
  locale: "vi" | "en";
  onApplied: () => Promise<void>;
}

export function SettingsJsonEditorSection({
  locale,
  onApplied,
}: SettingsJsonEditorSectionProps) {
  const isVi = locale === "vi";
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const loadJson = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const bundle = await fetchSettingsJsonApi();
      setText(JSON.stringify(bundle.settings, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings JSON");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadJson();
  }, [loadJson]);

  const handleFormat = () => {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setError(isVi ? "Giá trị phải là một JSON object." : "Value must be a JSON object.");
        return;
      }
      setText(JSON.stringify(parsed, null, 2));
      setError(null);
    } catch {
      setError(isVi ? "JSON không hợp lệ." : "Invalid JSON syntax.");
    }
  };

  const handleApply = async (confirmed = false) => {
    setError(null);
    setNotice(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError(isVi ? "JSON không hợp lệ. Vui lòng kiểm tra cú pháp." : "Invalid JSON syntax.");
      return;
    }
    const payload = unwrapSettingsPayload(parsed);
    if (!payload) {
      setError(isVi ? "Giá trị gốc phải là một JSON object." : "Root value must be a JSON object.");
      return;
    }
    if (mode === "replace" && !confirmed) {
      setReplaceConfirmOpen(true);
      return;
    }
    setSaving(true);
    try {
      const res = await importSettingsJsonApi(payload, mode);
      await loadJson();
      await onApplied();
      const skipMsg =
        res.skippedKeys.length > 0
          ? isVi
            ? ` (bỏ qua ${res.skippedKeys.length} khóa không hợp lệ/secret)`
            : ` (skipped ${res.skippedKeys.length} unknown/secret keys)`
          : "";
      setNotice(
        (isVi
          ? `Đã áp dụng ${res.appliedCount} khóa cấu hình.`
          : `Applied ${res.appliedCount} setting keys.`) + skipMsg
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply settings JSON");
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = async () => {
    try {
      const bundle = await fetchSettingsJsonApi();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pagewise-settings-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const obj = unwrapSettingsPayload(parsed) ?? parsed;
      setText(JSON.stringify(obj, null, 2));
      setNotice(
        isVi
          ? `Đã nạp file "${file.name}". Kiểm tra lại và nhấn Áp dụng JSON để lưu.`
          : `Loaded "${file.name}". Review and click Apply JSON to save.`
      );
      setError(null);
    } catch {
      setError(isVi ? "File JSON không hợp lệ." : "Invalid JSON file.");
    }
  };

  const confirmResetAll = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resetSettingsKeysApi();
      await loadJson();
      await onApplied();
      setNotice(
        isVi
          ? `Đã đặt lại ${res.resetCount} khóa về mặc định.`
          : `Reset ${res.resetCount} keys to default values.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSaving(false);
      setResetConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <SettingsProfilesPanel
        locale={locale}
        onApplied={async () => {
          await loadJson();
          await onApplied();
        }}
      />

      <section
        className="rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <SettingsJsonHeader isVi={isVi} />

        <SettingsJsonToolbar
          isVi={isVi}
          copied={copied}
          mode={mode}
          saving={saving}
          loading={loading}
          fileRef={fileRef}
          onFormat={handleFormat}
          onCopy={() => void handleCopy()}
          onDownload={() => void handleDownload()}
          onFileImport={(e) => void handleFileImport(e)}
          onModeChange={setMode}
          onApply={() => void handleApply()}
        />

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{isVi ? "Đang tải JSON..." : "Loading JSON..."}</span>
          </div>
        ) : (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={18}
            spellCheck={false}
            className="w-full rounded-lg border p-3.5 font-mono text-xs leading-relaxed outline-none resize-y"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        )}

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

        <SettingsJsonFooter
          isVi={isVi}
          saving={saving}
          onResetAll={() => setResetConfirmOpen(true)}
        />
      </section>

      <SettingsJsonConfirmDialogs
        isVi={isVi}
        saving={saving}
        replaceConfirmOpen={replaceConfirmOpen}
        resetConfirmOpen={resetConfirmOpen}
        onCancelReplace={() => setReplaceConfirmOpen(false)}
        onConfirmReplace={() => {
          setReplaceConfirmOpen(false);
          void handleApply(true);
        }}
        onCancelReset={() => {
          if (!saving) setResetConfirmOpen(false);
        }}
        onConfirmReset={() => void confirmResetAll()}
      />
    </div>
  );
}
