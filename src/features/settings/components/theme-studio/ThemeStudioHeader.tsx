"use client";

import { useRef } from "react";
import {
  Download,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import { CLASSIC_THEME_ID } from "../../theme-studio";
import type { SaveIndicatorState } from "../../types";
import { SaveStatusBadge } from "../SaveStatusBadge";

export type StudioViewMode = "gallery" | "editor" | "pairing";

export interface ThemeStudioHeaderProps {
  locale: "vi" | "en";
  activeName: string;
  activeThemeId: string;
  view: StudioViewMode;
  saveStatus: SaveIndicatorState;
  statusNotice: { kind: "ok" | "err"; text: string } | null;
  onSelectView: (view: StudioViewMode) => void;
  onCreateNew: () => void;
  onImportFile: (file: File) => void;
  onExport: () => void;
  onResetClassic: () => void;
}

export function ThemeStudioHeader({
  locale,
  activeName,
  activeThemeId,
  view,
  saveStatus,
  statusNotice,
  onSelectView,
  onCreateNew,
  onImportFile,
  onExport,
  onResetClassic,
}: ThemeStudioHeaderProps) {
  const isVi = locale === "vi";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <section
      className="rounded-xl border p-4 sm:p-6 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">
                {isVi ? "Studio Giao diện (UI Theme Studio)" : "UI Theme Studio"}
              </h2>
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {activeName}
              </span>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Khám phá 12 chủ đề nghệ thuật, chất liệu kính/bento, không gian nền, độ bo góc và tạo bộ giao diện mang dấu ấn riêng."
                : "Explore 12 handcrafted themes, glass/bento surfaces, atmospheric backdrops, corner geometry, and your own custom palettes."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SaveStatusBadge status={saveStatus} />
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isVi ? "Tạo Theme mới" : "New Theme"}</span>
          </button>
        </div>
      </div>

      {/* Navigation + Import/Export/Reset Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "gallery", icon: Palette, vi: "Thư viện Theme", en: "Theme Gallery" },
              { id: "pairing", icon: Monitor, vi: "Tự động Sáng/Tối OS", en: "OS Auto Pairing" },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectView(tab.id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isVi ? tab.vi : tab.en}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Upload className="h-3 w-3" />
            <span>{isVi ? "Nhập JSON" : "Import"}</span>
          </button>
          <button
            type="button"
            onClick={onExport}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Download className="h-3 w-3" />
            <span>{isVi ? "Xuất JSON" : "Export"}</span>
          </button>
          {activeThemeId !== CLASSIC_THEME_ID && (
            <button
              type="button"
              onClick={onResetClassic}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Về Classic" : "Classic"}</span>
            </button>
          )}
        </div>
      </div>

      {statusNotice && (
        <div
          className="rounded-lg border px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor:
              statusNotice.kind === "ok" ? "var(--success-soft)" : "var(--danger-soft)",
            borderColor: statusNotice.kind === "ok" ? "var(--success)" : "var(--danger)",
            color: statusNotice.kind === "ok" ? "var(--success)" : "var(--danger)",
          }}
        >
          {statusNotice.text}
        </div>
      )}
    </section>
  );
}
