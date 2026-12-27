"use client";

import React, { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChatProviderOption, ChatRuntimeOptions } from "@/features/chat";
import { updateCourseApi } from "../api";
import { notebookConfigSchema, type CourseDetail } from "../schemas";
import {
  ModelToolsTab,
  NotebookStyleTab,
  PopoverHeaderTabs,
} from "./CourseChatControlsPopoverParts";

interface CourseChatControlsPopoverProps {
  course: CourseDetail;
  providers: ChatProviderOption[];
  selectedProviderId: string;
  runtimeOptions: ChatRuntimeOptions;
  onChangeProvider: (providerId: string) => void;
  onChangeRuntime: (patch: Partial<ChatRuntimeOptions>) => void;
}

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
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)" }}
        >
          <PopoverHeaderTabs tab={tab} isVi={isVi} onSelectTab={setTab} onClose={() => setOpen(false)} />

          {tab === "model" ? (
            <ModelToolsTab
              isVi={isVi}
              providers={providers}
              selectedProviderId={selectedProviderId}
              runtimeOptions={runtimeOptions}
              onChangeProvider={onChangeProvider}
              onChangeRuntime={onChangeRuntime}
            />
          ) : (
            <NotebookStyleTab
              isVi={isVi}
              t={t}
              persona={persona}
              setPersona={setPersona}
              responseLength={responseLength}
              setResponseLength={setResponseLength}
              strictGrounding={strictGrounding}
              setStrictGrounding={setStrictGrounding}
              customInstructions={customInstructions}
              setCustomInstructions={setCustomInstructions}
              styleError={styleError}
              savingStyle={savingStyle}
              savedNotice={savedNotice}
              onSubmit={handleSaveNotebookStyle}
            />
          )}
        </div>
      )}
    </div>
  );
}
