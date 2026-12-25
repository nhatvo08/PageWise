"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Cpu, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChatProviderOption, ChatRuntimeOptions } from "@/features/chat";
import type { ReasoningEffortOption } from "@/lib/ai/provider-options";
import { updateCourseApi } from "../api";
import { notebookConfigSchema, type CourseDetail } from "../schemas";

interface CourseChatControlsPopoverProps {
  course: CourseDetail;
  providers: ChatProviderOption[];
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  onChangeProvider: (providerId: string) => void;
  onChangeRuntime: (patch: Partial<ChatRuntimeOptions>) => void;
}

const EFFORT_OPTIONS: ReasoningEffortOption[] = ["auto", "none", "low", "medium", "high"];

export function CourseChatControlsPopover({
  course,
  providers,
  selectedProviderId,
  runtimeOptions,
  onChangeProvider,
  onChangeRuntime,
}: CourseChatControlsPopoverProps) {
  const { locale, t } = useApp();
  const isVi = locale === "vi";
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"model" | "notebook">("model");
  const [savingStyle, setSavingStyle] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [styleError, setStyleError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const cfg = course.notebookConfig || notebookConfigSchema.parse({});
  const [persona, setPersona] = useState(cfg.persona);
  const [responseLength, setResponseLength] = useState(cfg.responseLength);
  const [strictGrounding, setStrictGrounding] = useState(cfg.strictGrounding);
  const [customInstructions, setCustomInstructions] = useState(cfg.customInstructions);

  useEffect(() => {
    const next = course.notebookConfig || notebookConfigSchema.parse({});
    setPersona(next.persona);
    setResponseLength(next.responseLength);
    setStrictGrounding(next.strictGrounding);
    setCustomInstructions(next.customInstructions);
  }, [course.notebookConfig]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) ??
    providers.find((p) => p.isDefaultChat) ??
    providers[0];

  const handleSaveNotebookStyle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStyle(true);
    setStyleError(null);
    try {
      await updateCourseApi(course.id, {
        notebookConfig: notebookConfigSchema.parse({
          persona,
          responseLength,
          strictGrounding,
          customInstructions,
        }),
      });
      window.dispatchEvent(new Event("pw-indexed"));
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } catch (err) {
      setStyleError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingStyle(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={t("nbControlsTitle")}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors hover:opacity-90"
        style={{
          backgroundColor: open ? "var(--accent-soft)" : "var(--bg-elevated)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
          color: open ? "var(--accent)" : "var(--text-secondary)",
        }}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden xl:inline max-w-[96px] truncate">
          {activeProvider?.model || t("nbControlsShort")}
        </span>
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-1.5 z-40 w-[300px] sm:w-[330px] rounded-2xl border shadow-2xl overflow-hidden text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3 py-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ backgroundColor: "var(--bg-secondary)" }}>
              <button
                type="button"
                onClick={() => setTab("model")}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: tab === "model" ? "var(--bg-elevated)" : "transparent",
                  color: tab === "model" ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Cpu className="h-3 w-3" />
                <span>{isVi ? "Model & Tools" : "Model & Tools"}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("notebook")}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: tab === "notebook" ? "var(--bg-elevated)" : "transparent",
                  color: tab === "notebook" ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Sparkles className="h-3 w-3" />
                <span>{isVi ? "Phong cách" : "Notebook Style"}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md p-1 opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {tab === "model" ? (
            <div className="p-3 space-y-3 max-h-[65vh] overflow-y-auto">
              {providers.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                    {isVi ? "Mô hình AI" : "AI Model"}
                  </label>
                  <select
                    value={selectedProviderId}
                    onChange={(e) => onChangeProvider(e.target.value)}
                    className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <option value="">
                      {isVi ? "Mặc định theo Cài đặt AI Task" : "Default (AI Task Settings)"}
                    </option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.model}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {isVi ? "Mức suy luận (Reasoning)" : "Reasoning Effort"}
                </label>
                <div className="grid grid-cols-5 gap-1">
                  {EFFORT_OPTIONS.map((opt) => {
                    const active = (runtimeOptions.reasoningEffort ?? "auto") === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onChangeRuntime({ reasoningEffort: opt })}
                        className="rounded-lg border py-1 text-[10.5px] font-medium capitalize cursor-pointer"
                        style={{
                          backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                          borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          color: active ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>
                    {isVi ? "Độ sáng tạo (Temperature)" : "Temperature"}
                  </span>
                  <span className="font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                    {runtimeOptions.temperature ?? "auto"}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.1}
                  value={runtimeOptions.temperature ?? 0.35}
                  onChange={(e) => onChangeRuntime({ temperature: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </div>

              <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <ToggleOption
                  label={isVi ? "Công cụ Agent đọc sâu & đối chiếu nguồn" : "Agentic multi-source tools"}
                  checked={runtimeOptions.agenticTools !== false}
                  onChange={(v) => onChangeRuntime({ agenticTools: v })}
                />
                <ToggleOption
                  label={isVi ? "Tìm kiếm Web & đọc URL" : "Web search & URL context"}
                  checked={Boolean(runtimeOptions.webSearch)}
                  onChange={(v) => onChangeRuntime({ webSearch: v, urlContext: v })}
                />
                <ToggleOption
                  label={isVi ? "Chạy mã tính toán (Code Sandbox)" : "Code execution sandbox"}
                  checked={Boolean(runtimeOptions.codeExecution)}
                  onChange={(v) => onChangeRuntime({ codeExecution: v })}
                />
                <ToggleOption
                  label={isVi ? "Tự động duyệt lưu an toàn (Studio/Flashcards)" : "Auto-approve safe writes"}
                  checked={Boolean(runtimeOptions.autoApproveSafeWrites)}
                  onChange={(v) => onChangeRuntime({ autoApproveSafeWrites: v })}
                />
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveNotebookStyle} className="p-3 space-y-2.5 max-h-[65vh] overflow-y-auto">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {t("nbPersona")}
                </label>
                <select
                  value={persona}
                  onChange={(e) => setPersona(e.target.value as typeof persona)}
                  className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
                >
                  {(["tutor", "critic", "exam", "executive", "custom"] as const).map((v, i) => (
                    <option value={v} key={v}>
                      {t("nbPersonas").split("|")[i]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {t("nbLength2")}
                </label>
                <select
                  value={responseLength}
                  onChange={(e) => setResponseLength(e.target.value as typeof responseLength)}
                  className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
                >
                  {(["short", "balanced", "deep"] as const).map((v, i) => (
                    <option value={v} key={v}>
                      {t("nbLengths").split("|")[i]}
                    </option>
                  ))}
                </select>
              </div>

              <ToggleOption
                label={t("nbScopeStrict")}
                checked={strictGrounding}
                onChange={setStrictGrounding}
              />

              <div className="space-y-1">
                <label className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {isVi ? "Chỉ dẫn tùy chỉnh cho môn học" : "Custom course instructions"}
                </label>
                <textarea
                  rows={3}
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder={t("nbCustom2")}
                  maxLength={4000}
                  className="w-full rounded-lg border p-2 text-xs outline-none resize-none"
                  style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
                />
              </div>

              {styleError && (
                <p className="text-[11px]" style={{ color: "var(--danger)" }}>
                  {styleError}
                </p>
              )}

              <button
                type="submit"
                disabled={savingStyle}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {savedNotice ? <Check className="h-3.5 w-3.5" /> : null}
                <span>
                  {savedNotice ? (isVi ? "Đã lưu" : "Saved") : t("nbStore")}
                </span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

function ToggleOption({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 cursor-pointer py-0.5">
      <span className="text-[11.5px]" style={{ color: "var(--text-primary)" }}>
        {label}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-[var(--accent)] cursor-pointer"
      />
    </label>
  );
}
