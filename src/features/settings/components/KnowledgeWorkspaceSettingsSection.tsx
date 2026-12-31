"use client";

import React from "react";
import Link from "next/link";
import { BookOpen, FolderKanban, FolderSync, Network, RotateCcw, Trash2 } from "lucide-react";
import {
  DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS,
  type AudioLengthDefault,
  type HighlightColorDefault,
  type KnowledgeWorkspaceSettings,
  type VaultAttachmentDefaultView,
  type VaultSyncMode,
} from "../domain-settings-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface KnowledgeWorkspaceSettingsSectionProps {
  locale: "vi" | "en";
  settings: KnowledgeWorkspaceSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: KnowledgeWorkspaceSettings, immediate?: boolean) => void;
}

type PatchKnowledgeSettings = (
  partial: Partial<KnowledgeWorkspaceSettings>,
  immediate?: boolean
) => void;

const HIGHLIGHT_SWATCHES: Array<{
  id: HighlightColorDefault;
  color: string;
  labelVi: string;
  labelEn: string;
}> = [
  { id: "yellow", color: "#facc15", labelVi: "Vàng", labelEn: "Yellow" },
  { id: "green", color: "#4ade80", labelVi: "Xanh lá", labelEn: "Green" },
  { id: "blue", color: "#60a5fa", labelVi: "Xanh dương", labelEn: "Blue" },
  { id: "pink", color: "#f472b6", labelVi: "Hồng", labelEn: "Pink" },
  { id: "purple", color: "#c084fc", labelVi: "Tím", labelEn: "Purple" },
];

function ReaderWorkspaceCard({
  isVi,
  settings,
  saveStatus,
  patch,
  onReset,
}: {
  isVi: boolean;
  settings: KnowledgeWorkspaceSettings;
  saveStatus: SaveIndicatorState;
  patch: PatchKnowledgeSettings;
  onReset: () => void;
}) {
  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-4"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <BookOpen className="h-4 w-4 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
          <div>
            <h2 className="text-base font-semibold">
              {isVi ? "Trình đọc tài liệu (Reader)" : "Document Reader"}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Màu highlight mặc định, lưu vị trí cuộn, số trang và tỷ lệ chia màn hình."
                : "Default highlight color, scroll persistence, page badges, and split-pane ratio."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SaveStatusBadge status={saveStatus} />
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isVi ? "Mặc định" : "Reset"}</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
          {isVi ? "Màu highlight mặc định" : "Default highlight color"}
        </span>
        <div className="flex flex-wrap gap-2">
          {HIGHLIGHT_SWATCHES.map((sw) => {
            const active = settings.readerDefaultHighlightColor === sw.id;
            return (
              <button
                key={sw.id}
                type="button"
                onClick={() => patch({ readerDefaultHighlightColor: sw.id }, true)}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sw.color }} />
                <span>{isVi ? sw.labelVi : sw.labelEn}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="block space-y-1">
          <div className="flex justify-between">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Tỷ lệ khung đọc (%)" : "Default split ratio (%)"}
            </span>
            <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
              {settings.readerDefaultSplitRatio}%
            </span>
          </div>
          <input
            type="range"
            min={35}
            max={80}
            value={settings.readerDefaultSplitRatio}
            onChange={(e) => patch({ readerDefaultSplitRatio: Number(e.target.value) })}
            className="w-full accent-[var(--accent)] mt-1.5"
          />
        </label>
        <label
          className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.readerAutoSaveScroll}
            onChange={(e) => patch({ readerAutoSaveScroll: e.target.checked }, true)}
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">{isVi ? "Tự lưu vị trí đọc" : "Auto-save scroll position"}</span>
        </label>
        <label
          className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <input
            type="checkbox"
            checked={settings.readerShowPageNumbers}
            onChange={(e) => patch({ readerShowPageNumbers: e.target.checked }, true)}
            className="accent-[var(--accent)]"
          />
          <span className="font-medium">{isVi ? "Hiển thị số trang" : "Show page numbers"}</span>
        </label>
      </div>
    </section>
  );
}

function NotesVaultGraphCard({
  isVi,
  settings,
  patch,
}: {
  isVi: boolean;
  settings: KnowledgeWorkspaceSettings;
  patch: PatchKnowledgeSettings;
}) {
  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-4"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-2">
        <Network className="h-4 w-4" style={{ color: "var(--accent)" }} />
        <h3 className="text-sm font-semibold">
          {isVi ? "Notes Vault, Daily Note & Graph" : "Notes Vault, Daily Notes & Graph"}
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="block space-y-1">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Định dạng tên Daily Note" : "Daily note date format"}
          </span>
          <input
            value={settings.vaultDailyNoteFormat}
            onChange={(e) => patch({ vaultDailyNoteFormat: e.target.value })}
            placeholder="YYYY-MM-DD"
            className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Lực đẩy Graph (charge)" : "Graph charge strength"}
            </span>
            <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
              {settings.graphChargeStrength}
            </span>
          </div>
          <input
            type="range"
            min={-600}
            max={-40}
            step={10}
            value={settings.graphChargeStrength}
            onChange={(e) => patch({ graphChargeStrength: Number(e.target.value) })}
            className="w-full accent-[var(--accent)] mt-1.5"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        {[
          { key: "vaultAutoSyncOnSave" as const, vi: "Cập nhật các thẻ trình duyệt khác khi lưu ghi chú", en: "Refresh other vault tabs when saving notes" },
          { key: "vaultWikiLinkPreview" as const, vi: "Xem trước [[Wiki-link]]", en: "Wiki-link hover preview" },
          { key: "graphShowOrphans" as const, vi: "Hiện ghi chú mồ côi trên Graph", en: "Show orphan nodes on graph" },
        ].map((item) => (
          <label
            key={item.key}
            className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <input
              type="checkbox"
              checked={settings[item.key]}
              onChange={(e) => patch({ [item.key]: e.target.checked }, true)}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">{isVi ? item.vi : item.en}</span>
          </label>
        ))}
      </div>

      <div
        className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t pt-4 text-xs"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <label className="block space-y-1">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Hiển thị tài liệu đính kèm mặc định" : "Default attachment embed view"}
          </span>
          <select
            value={settings.vaultAttachmentDefaultView}
            onChange={(e) =>
              patch(
                { vaultAttachmentDefaultView: e.target.value as VaultAttachmentDefaultView },
                true
              )
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="compact">{isVi ? "Thẻ thông minh gọn" : "Compact smart card"}</option>
            <option value="expanded">{isVi ? "Mở sẵn xem trực tiếp" : "Expanded inline preview"}</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Tự động dọn Thùng rác Ghi chú" : "Notes Trash auto-purge"}
          </span>
          <select
            value={settings.vaultTrashRetentionDays}
            onChange={(e) =>
              patch({ vaultTrashRetentionDays: Number(e.target.value) }, true)
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value={7}>{isVi ? "Sau 7 ngày" : "After 7 days"}</option>
            <option value={30}>{isVi ? "Sau 30 ngày" : "After 30 days"}</option>
            <option value={90}>{isVi ? "Sau 90 ngày" : "After 90 days"}</option>
            <option value={0}>{isVi ? "Không tự xóa" : "Never"}</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Chế độ đồng bộ thư mục Local" : "Local folder sync mode"}
          </span>
          <select
            value={settings.vaultSyncMode}
            onChange={(e) =>
              patch({ vaultSyncMode: e.target.value as VaultSyncMode }, true)
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="two_way">{isVi ? "2 chiều (PageWise ⇄ Local)" : "Two-way"}</option>
            <option value="push_only">{isVi ? "Chỉ đẩy ra máy" : "Push only"}</option>
            <option value="pull_only">{isVi ? "Chỉ kéo về" : "Pull only"}</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
        <Link
          href="/notes?settings=trash"
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium hover:bg-[var(--bg-hover)]"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <Trash2 className="h-3.5 w-3.5" style={{ color: "var(--danger)" }} />
          <span>{isVi ? "Mở Thùng rác Ghi chú" : "Open Notes Trash"}</span>
        </Link>
        <Link
          href="/notes?settings=sync"
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium hover:bg-[var(--bg-hover)]"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <FolderSync className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{isVi ? "Cấu hình Đồng bộ thư mục Local" : "Configure Local Folder Sync"}</span>
        </Link>
      </div>
    </section>
  );
}

function CoursesStudioCard({
  isVi,
  settings,
  patch,
}: {
  isVi: boolean;
  settings: KnowledgeWorkspaceSettings;
  patch: PatchKnowledgeSettings;
}) {
  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-4"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-center gap-2">
        <FolderKanban className="h-4 w-4" style={{ color: "var(--accent)" }} />
        <h3 className="text-sm font-semibold">
          {isVi ? "Courses, Studio Audio & Đề thi" : "Courses, Studio Audio & Exams"}
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="block space-y-1">
          <div className="flex justify-between">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Tốc độ Audio mặc định" : "Default audio speed"}
            </span>
            <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
              {settings.courseDefaultAudioRate.toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            min={0.75}
            max={2}
            step={0.05}
            value={settings.courseDefaultAudioRate}
            onChange={(e) => patch({ courseDefaultAudioRate: Number(e.target.value) })}
            className="w-full accent-[var(--accent)] mt-1.5"
          />
        </label>
        <label className="block space-y-1">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Độ dài Audio Overview" : "Audio Overview length"}
          </span>
          <select
            value={settings.courseDefaultAudioLength}
            onChange={(e) => patch({ courseDefaultAudioLength: e.target.value as AudioLengthDefault }, true)}
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <option value="short">{isVi ? "Ngắn gọn" : "Short"}</option>
            <option value="standard">{isVi ? "Tiêu chuẩn" : "Standard"}</option>
            <option value="deep">{isVi ? "Chuyên sâu" : "Deep dive"}</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Thời gian mục tiêu cho đề mới (phút)" : "Target duration for new exams (min)"}
          </span>
          <input
            type="number"
            min={5}
            max={180}
            value={settings.courseExamDefaultMinutes}
            onChange={(e) =>
              patch({
                courseExamDefaultMinutes: Math.max(5, Math.min(180, Math.trunc(Number(e.target.value) || 30))),
              })
            }
            className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          />
        </label>
      </div>

      <label
        className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer text-xs max-w-md"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <input
          type="checkbox"
          checked={settings.courseExamStrictGrading}
          onChange={(e) => patch({ courseExamStrictGrading: e.target.checked }, true)}
          className="accent-[var(--accent)]"
        />
        <span className="font-medium">
          {isVi ? "Yêu cầu đáp án mẫu kèm tiêu chí tự chấm nghiêm ngặt" : "Require strict self-grading rubrics in answer keys"}
        </span>
      </label>
    </section>
  );
}

export function KnowledgeWorkspaceSettingsSection({
  locale,
  settings,
  saveStatus,
  onChange,
}: KnowledgeWorkspaceSettingsSectionProps) {
  const isVi = locale === "vi";
  const patch: PatchKnowledgeSettings = (partial, immediate = false) =>
    onChange({ ...settings, ...partial }, immediate);

  return (
    <div className="space-y-5">
      <ReaderWorkspaceCard
        isVi={isVi}
        settings={settings}
        saveStatus={saveStatus}
        patch={patch}
        onReset={() => onChange({ ...DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS }, true)}
      />
      <NotesVaultGraphCard isVi={isVi} settings={settings} patch={patch} />
      <CoursesStudioCard isVi={isVi} settings={settings} patch={patch} />
    </div>
  );
}
