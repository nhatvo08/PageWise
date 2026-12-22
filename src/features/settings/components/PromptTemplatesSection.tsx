"use client";

import React, { useMemo, useState } from "react";
import { Eye, FileCode2, RotateCcw, ShieldCheck } from "lucide-react";
import {
  PROMPT_TEMPLATE_CATALOG,
  getDefaultPromptTemplate,
  renderPromptTemplate,
  type PromptTemplateTaskId,
} from "../prompt-template-types";
import type { AppSettingsValues, SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface PromptTemplatesSectionProps {
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function PromptTemplatesSection({
  locale,
  appSettings,
  saveStatus,
  onUpdate,
}: PromptTemplatesSectionProps) {
  const isVi = locale === "vi";
  const [selectedId, setSelectedId] = useState<PromptTemplateTaskId>("summary");
  const [showOriginal, setShowOriginal] = useState(false);

  const overrides = appSettings.promptTemplateOverrides;
  const activeDef =
    PROMPT_TEMPLATE_CATALOG.find((p) => p.id === selectedId) ??
    PROMPT_TEMPLATE_CATALOG[0];
  const defaultTemplate = getDefaultPromptTemplate(selectedId, locale);
  const currentOverride = overrides[selectedId];
  const effectiveValue = currentOverride ?? defaultTemplate;
  const isOverridden = Boolean(currentOverride);

  const setTemplateValue = (value: string) => {
    const next = { ...overrides };
    if (!value.trim() || value.trim() === defaultTemplate.trim()) {
      delete next[selectedId];
    } else {
      next[selectedId] = value;
    }
    onUpdate({ promptTemplateOverrides: next });
  };

  const resetCurrent = () => {
    const next = { ...overrides };
    delete next[selectedId];
    onUpdate({ promptTemplateOverrides: next }, { immediate: true });
  };

  const insertVariable = (variable: string) => {
    setTemplateValue(`${effectiveValue}${effectiveValue.endsWith(" ") ? "" : " "}{{${variable}}}`);
  };

  const previewText = useMemo(() => {
    return renderPromptTemplate(effectiveValue, {
      level: appSettings.learnerLevel,
      style: appSettings.explanationStyle,
      language: locale === "vi" ? "Tiếng Việt" : "English",
      preserveTerms: appSettings.preserveEnglishTerms
        ? isVi
          ? "Giữ thuật ngữ chuyên ngành tiếng Anh trong ngoặc."
          : "Keep original English technical terms where helpful."
        : "",
      customInstructions: appSettings.customStudyInstructions,
      input: isVi ? "[Nội dung tài liệu / ghi chú...]" : "[Source document / note text...]",
    });
  }, [
    effectiveValue,
    appSettings.learnerLevel,
    appSettings.explanationStyle,
    appSettings.preserveEnglishTerms,
    appSettings.customStudyInstructions,
    locale,
    isVi,
  ]);

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <FileCode2
            className="h-4 w-4 mt-0.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <div>
            <h2 className="text-base font-semibold">
              {isVi ? "Mẫu Prompt hệ thống (Template Overrides)" : "Prompt Template Overrides"}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Ghi đè prompt gốc cho từng bộ sinh AI với biến động. Ràng buộc JSON output schema vẫn được giữ riêng để tránh lỗi định dạng."
                : "Customize generator prompts using dynamic variables. Structured JSON output schemas remain enforced separately."}
            </p>
          </div>
        </div>
        <SaveStatusBadge status={saveStatus} />
      </div>

      {/* Generator selector pills */}
      <div className="flex flex-wrap gap-1.5">
        {PROMPT_TEMPLATE_CATALOG.map((item) => {
          const active = item.id === selectedId;
          const modified = Boolean(overrides[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <span>{isVi ? item.labelVi : item.labelEn}</span>
              {modified && (
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Active editor */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">
                {isVi ? activeDef.labelVi : activeDef.labelEn}
              </span>
              {activeDef.structuredOutput && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>{isVi ? "JSON Schema bảo vệ" : "JSON Schema protected"}</span>
                </span>
              )}
              {isOverridden && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                  }}
                >
                  {isVi ? "Đang ghi đè" : "Overridden"}
                </span>
              )}
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              {isVi ? activeDef.descVi : activeDef.descEn}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Eye className="h-3 w-3" />
              <span>{showOriginal ? (isVi ? "Ẩn gốc" : "Hide original") : isVi ? "Xem gốc" : "View original"}</span>
            </button>
            {isOverridden && (
              <button
                type="button"
                onClick={resetCurrent}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{isVi ? "Reset mặc định" : "Reset"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Variable chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Chèn biến:" : "Insert variable:"}
          </span>
          {activeDef.variables.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => insertVariable(v)}
              className="rounded-md border px-2 py-0.5 font-mono text-[10.5px] cursor-pointer hover:bg-[var(--accent-soft)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
            >
              {`{{${v}}}`}
            </button>
          ))}
        </div>

        <textarea
          rows={5}
          maxLength={6000}
          value={effectiveValue}
          onChange={(e) => setTemplateValue(e.target.value)}
          className="w-full rounded-lg border p-3 font-mono text-xs leading-relaxed outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />

        {showOriginal && (
          <div
            className="rounded-lg border p-3 space-y-1"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
              {isVi ? "Prompt mặc định gốc" : "Original default prompt"}
            </div>
            <p className="font-mono text-[11px] leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>
              {defaultTemplate}
            </p>
          </div>
        )}

        <div
          className="rounded-lg border p-3 space-y-1"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            {isVi ? "Xem trước sau khi nội suy biến" : "Rendered preview"}
          </div>
          <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>
            {previewText}
          </p>
        </div>
      </div>
    </section>
  );
}
