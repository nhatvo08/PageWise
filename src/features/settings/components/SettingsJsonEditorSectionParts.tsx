"use client";

import React from "react";
import { Braces, Check, Copy, Download, Loader2, RotateCcw, ShieldCheck, Upload } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export function SettingsJsonHeader({ isVi }: { isVi: boolean }) {
  return (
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
        style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
      >
        <ShieldCheck className="h-3 w-3" />
        <span>{isVi ? "Đã ẩn secrets" : "Secrets stripped"}</span>
      </span>
    </div>
  );
}

export function SettingsJsonFooter({
  isVi,
  saving,
  onResetAll,
}: {
  isVi: boolean;
  saving: boolean;
  onResetAll: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between pt-2 border-t"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        {isVi
          ? "Đặt lại chỉ xóa tùy chỉnh trong app_settings; API keys và nhà cung cấp AI được giữ nguyên."
          : "Reset only clears app_settings overrides; API keys and AI providers remain untouched."}
      </span>
      <button
        type="button"
        disabled={saving}
        onClick={onResetAll}
        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--danger-soft)] disabled:opacity-40 shrink-0"
        style={{ borderColor: "var(--danger)", color: "var(--danger)" }}
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>{isVi ? "Reset tất cả" : "Reset all"}</span>
      </button>
    </div>
  );
}

export function unwrapSettingsPayload(parsed: unknown): Record<string, unknown> | null {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  if (
    "settings" in record &&
    typeof record.settings === "object" &&
    record.settings !== null &&
    !Array.isArray(record.settings)
  ) {
    return record.settings as Record<string, unknown>;
  }
  return record;
}

export function SettingsJsonToolbar({
  isVi,
  copied,
  mode,
  saving,
  loading,
  fileRef,
  onFormat,
  onCopy,
  onDownload,
  onFileImport,
  onModeChange,
  onApply,
}: {
  isVi: boolean;
  copied: boolean;
  mode: "merge" | "replace";
  saving: boolean;
  loading: boolean;
  fileRef: React.RefObject<HTMLInputElement | null>;
  onFormat: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onFileImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onModeChange: (next: "merge" | "replace") => void;
  onApply: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onFormat}
        className="rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {isVi ? "Định dạng" : "Format"}
      </button>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? (isVi ? "Đã chép" : "Copied") : isVi ? "Sao chép" : "Copy"}</span>
      </button>
      <button
        type="button"
        onClick={onDownload}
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
        onChange={onFileImport}
        className="hidden"
      />

      <div className="ml-auto flex items-center gap-2">
        <select
          value={mode}
          onChange={(e) => onModeChange(e.target.value as "merge" | "replace")}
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
          onClick={onApply}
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
  );
}

export function SettingsJsonConfirmDialogs({
  isVi,
  saving,
  replaceConfirmOpen,
  resetConfirmOpen,
  onCancelReplace,
  onConfirmReplace,
  onCancelReset,
  onConfirmReset,
}: {
  isVi: boolean;
  saving: boolean;
  replaceConfirmOpen: boolean;
  resetConfirmOpen: boolean;
  onCancelReplace: () => void;
  onConfirmReplace: () => void;
  onCancelReset: () => void;
  onConfirmReset: () => void;
}) {
  return (
    <>
      <ConfirmDialog
        open={replaceConfirmOpen}
        title={isVi ? "Thay thế cấu hình hiện tại?" : "Replace current settings?"}
        description={
          isVi
            ? "Mục không có trong JSON sẽ trở về mặc định."
            : "Settings omitted from the JSON will return to defaults."
        }
        confirmLabel={isVi ? "Thay thế" : "Replace"}
        cancelLabel={isVi ? "Hủy" : "Cancel"}
        danger
        onCancel={onCancelReplace}
        onConfirm={onConfirmReplace}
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
        onCancel={onCancelReset}
        onConfirm={onConfirmReset}
      />
    </>
  );
}
