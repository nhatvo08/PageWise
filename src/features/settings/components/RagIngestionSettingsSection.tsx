"use client";

import React from "react";
import { AlertTriangle, RotateCcw, ScanSearch, SearchCheck } from "lucide-react";
import {
  DEFAULT_RAG_SETTINGS,
  type OcrLanguageMode,
  type RagSettings,
} from "../domain-settings-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface RagIngestionSettingsSectionProps {
  locale: "vi" | "en";
  settings: RagSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: RagSettings, immediate?: boolean) => void;
}

export function RagIngestionSettingsSection({
  locale,
  settings,
  saveStatus,
  onChange,
}: RagIngestionSettingsSectionProps) {
  const isVi = locale === "vi";
  const patch = (partial: Partial<RagSettings>, immediate = false) => {
    const next = { ...settings, ...partial };
    next.chunkOverlapChars = Math.min(next.chunkOverlapChars, Math.floor(next.chunkSizeChars / 2));
    onChange(next, immediate);
  };

  return (
    <div className="space-y-5">
      <section
        className="rounded-xl border p-5 sm:p-6 space-y-5"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <SearchCheck className="h-4 w-4 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
            <div>
              <h2 className="text-base font-semibold">
                {isVi ? "Hybrid RAG & Tìm kiếm" : "Hybrid RAG & Retrieval"}
              </h2>
              <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                {isVi
                  ? "Tinh chỉnh công thức Reciprocal Rank Fusion (RRF), trọng số Vector/FTS5 và số đoạn trích dẫn."
                  : "Tune Reciprocal Rank Fusion (RRF), Vector/FTS5 weights, and retrieval limits."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SaveStatusBadge status={saveStatus} />
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_RAG_SETTINGS }, true)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isVi ? "Mặc định" : "Reset"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              RRF_K (10–200)
            </span>
            <input
              type="number"
              min={10}
              max={200}
              value={settings.rrfK}
              onChange={(e) => patch({ rrfK: Math.max(10, Math.min(200, Math.trunc(Number(e.target.value) || 60))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Trọng số Vector" : "Vector weight"}
            </span>
            <input
              type="number"
              min={0.1}
              max={5}
              step={0.05}
              value={settings.vectorWeight}
              onChange={(e) => patch({ vectorWeight: Math.max(0.1, Math.min(5, Number(e.target.value) || 1.15)) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Trọng số FTS5" : "FTS5 weight"}
            </span>
            <input
              type="number"
              min={0.1}
              max={5}
              step={0.05}
              value={settings.ftsWeight}
              onChange={(e) => patch({ ftsWeight: Math.max(0.1, Math.min(5, Number(e.target.value) || 1)) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Số đoạn trích dẫn (đơn tài liệu)" : "Single-doc chunk limit"}
            </span>
            <input
              type="number"
              min={2}
              max={20}
              value={settings.retrievalLimit}
              onChange={(e) => patch({ retrievalLimit: Math.max(2, Math.min(20, Math.trunc(Number(e.target.value) || 6))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Số đoạn liên tài liệu" : "Cross-doc chunk limit"}
            </span>
            <input
              type="number"
              min={2}
              max={24}
              value={settings.crossDocLimit}
              onChange={(e) => patch({ crossDocLimit: Math.max(2, Math.min(24, Math.trunc(Number(e.target.value) || 8))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Tối đa mỗi tài liệu (đa dạng nguồn)" : "Max chunks per document"}
            </span>
            <input
              type="number"
              min={1}
              max={12}
              value={settings.maxPerDocument}
              onChange={(e) => patch({ maxPerDocument: Math.max(1, Math.min(12, Math.trunc(Number(e.target.value) || 4))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          {[
            { key: "enableRerank" as const, vi: "Bật Reranking kết quả", en: "Enable listwise reranking" },
            { key: "enableQueryRewrite" as const, vi: "Tự viết lại câu hỏi tiếp nối", en: "Enable query rewrite" },
            { key: "expandNeighbors" as const, vi: "Mở rộng đoạn liền kề", en: "Expand neighbor chunks" },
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
      </section>

      <section
        className="rounded-xl border p-5 sm:p-6 space-y-4"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2">
          <ScanSearch className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h3 className="text-sm font-semibold">
            {isVi ? "Phân đoạn (Chunking) & OCR" : "Ingestion Chunking & OCR"}
          </h3>
        </div>

        <div
          className="rounded-lg border px-3 py-2 text-[11.5px] flex items-start gap-2"
          style={{ backgroundColor: "rgba(245,158,11,0.1)", borderColor: "rgba(245,158,11,0.35)", color: "#d97706" }}
        >
          <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>
            {isVi
              ? "Thay đổi kích thước chunk hoặc overlap chỉ áp dụng cho tài liệu tải lên mới hoặc sau khi lập chỉ mục lại."
              : "Chunk size and overlap changes apply to newly ingested documents or after re-indexing."}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Kích thước chunk (ký tự)" : "Chunk size (chars)"}
            </span>
            <input
              type="number"
              min={400}
              max={4000}
              step={100}
              value={settings.chunkSizeChars}
              onChange={(e) => patch({ chunkSizeChars: Math.max(400, Math.min(4000, Math.trunc(Number(e.target.value) || 1400))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Overlap giữa chunk (ký tự)" : "Chunk overlap (chars)"}
            </span>
            <input
              type="number"
              min={0}
              max={Math.min(1000, Math.floor(settings.chunkSizeChars / 2))}
              step={50}
              value={settings.chunkOverlapChars}
              onChange={(e) => patch({ chunkOverlapChars: Math.max(0, Math.min(1000, Math.trunc(Number(e.target.value) || 0))) })}
              className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-medium" style={{ color: "var(--text-secondary)" }}>
              {isVi ? "Ngôn ngữ OCR mặc định" : "Default OCR language"}
            </span>
            <select
              value={settings.ocrLanguage}
              onChange={(e) => patch({ ocrLanguage: e.target.value as OcrLanguageMode }, true)}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
            >
              <option value="auto">{isVi ? "Tự động" : "Auto"}</option>
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
              <option value="vi+en">Song ngữ (VI + EN)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label
            className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <input
              type="checkbox"
              checked={settings.autoEmbedOnUpload}
              onChange={(e) => patch({ autoEmbedOnUpload: e.target.checked }, true)}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">
              {isVi ? "Tự tạo Vector Embedding khi tải tài liệu" : "Auto-embed on upload"}
            </span>
          </label>
          <label
            className="rounded-lg border p-3 flex items-center gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
          >
            <input
              type="checkbox"
              checked={settings.ocrAutoFallback}
              onChange={(e) => patch({ ocrAutoFallback: e.target.checked }, true)}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">
              {isVi ? "Gợi ý Vision OCR khi phát hiện PDF quét" : "Suggest Vision OCR for scanned PDFs"}
            </span>
          </label>
        </div>
      </section>
    </div>
  );
}
