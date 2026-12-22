"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Braces,
  Check,
  Copy,
  Download,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import {
  fetchSettingsJsonApi,
  importSettingsJsonApi,
  resetSettingsKeysApi,
} from "../hub-api";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SettingsProfilesPanel } from "./SettingsProfilesPanel";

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
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      setError(isVi ? "Giá trị gốc phải là một JSON object." : "Root value must be a JSON object.");
      return;
    }
    const payload =
      "settings" in (parsed as Record<string, unknown>) &&
      typeof (parsed as Record<string, unknown>).settings === "object" &&
      (parsed as Record<string, unknown>).settings !== null &&
      !Array.isArray((parsed as Record<string, unknown>).settings)
        ? ((parsed as Record<string, unknown>).settings as Record<string, unknown>)
        : (parsed as Record<string, unknown>);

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
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json",
      });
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
      const content = await file.text();
      const parsed = JSON.parse(content);
      const obj =
        parsed &&
        typeof parsed === "object" &&
        "settings" in parsed &&
        typeof parsed.settings === "object"
          ? parsed.settings
          : parsed;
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

  const handleResetAll = () => {
    setResetConfirmOpen(true);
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
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Braces className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <h2 className="text-sm font-semibold">
                {isVi ? "Trình sửa JSON cấu hình" : "Raw Settings JSON Editor"}
              </h2>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Chỉnh sửa trực tiếp hoặc xuất/nhập cấu hình JSON. Các API key & secret được tự động loại bỏ để đảm bảo an toàn."
                : "Inspect, edit, export, or import settings as raw JSON. API keys and secrets are automatically stripped."}
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium shrink-0"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <ShieldCheck className="h-3 w-3" />
            <span>{isVi ? "Đã ẩn secrets" : "Secrets stripped"}</span>
          </span>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleFormat}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {isVi ? "Định dạng" : "Format"}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? (isVi ? "Đã chép" : "Copied") : isVi ? "Sao chép" : "Copy"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isVi ? "Xuất .json" : "Export .json"}</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isVi ? "Nhập .json" : "Import .json"}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileImport(e)}
            className="hidden"
          />

          <div className="ml-auto flex items-center gap-2">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "merge" | "replace")}
              className="rounded-lg border px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="merge">{isVi ? "Gộp (Merge)" : "Merge"}</option>
              <option value="replace">{isVi ? "Thay thế (Replace)" : "Replace"}</option>
            </select>
            <button
              type="button"
              disabled={saving || loading}
              onClick={() => void handleApply()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isVi ? "Áp dụng JSON" : "Apply JSON"}</span>
            </button>
          </div>
        </div>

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

        <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Đặt lại chỉ xóa tùy chỉnh trong app_settings; API keys và nhà cung cấp AI được giữ nguyên."
              : "Reset only clears app_settings overrides; API keys and AI providers remain untouched."}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={handleResetAll}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--danger-soft)] disabled:opacity-40 shrink-0"
            style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isVi ? "Reset tất cả" : "Reset all"}</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={replaceConfirmOpen}
        title={isVi ? "Thay thế cấu hình hiện tại?" : "Replace current settings?"}
        description={isVi ? "Mục không có trong JSON sẽ trở về mặc định." : "Settings omitted from the JSON will return to defaults."}
        confirmLabel={isVi ? "Thay thế" : "Replace"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        onCancel={() => setReplaceConfirmOpen(false)}
        onConfirm={() => { setReplaceConfirmOpen(false); void handleApply(true); }}
      />
      <ConfirmDialog
        open={resetConfirmOpen}
        title={
          isVi
            ? "Đặt lại toàn bộ cài đặt về mặc định?"
            : "Reset all global settings to defaults?"
        }
        description={
          isVi
            ? "Toàn bộ tùy chỉnh trong app_settings sẽ trở về mặc định. API keys và nhà cung cấp AI sẽ được giữ nguyên."
            : "All app_settings overrides will be restored to defaults. API keys and AI providers will be preserved."
        }
        confirmLabel={isVi ? "Đặt lại tất cả" : "Reset all"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        loading={saving}
        onCancel={() => {
          if (!saving) setResetConfirmOpen(false);
        }}
        onConfirm={() => void confirmResetAll()}
      />
    </div>
  );
}
