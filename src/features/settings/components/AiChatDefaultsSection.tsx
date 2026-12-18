"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Globe,
  Link2,
  MessageSquareText,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  AppSettingsValues,
  ProviderRow,
  SaveIndicatorState,
} from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

interface AiChatDefaultsSectionProps {
  providers: ProviderRow[];
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

const BUILTIN_ASSISTANT_OPTIONS = [
  { id: "general", labelVi: "Trợ lý Đa năng (General)", labelEn: "General Assistant" },
  { id: "coder", labelVi: "Kiến trúc sư Lập trình (Coding)", labelEn: "Coding Architect" },
  { id: "researcher", labelVi: "Nghiên cứu & Tổng hợp (Research)", labelEn: "Deep Research" },
  { id: "writer", labelVi: "Biên tập & Viết lách (Writing)", labelEn: "Writing & Editing" },
  { id: "translator", labelVi: "Dịch thuật Chuẩn ngữ cảnh", labelEn: "Context Translator" },
  { id: "coach", labelVi: "Gia sư & Huấn luyện học tập", labelEn: "Study Coach" },
] as const;

export function AiChatDefaultsSection({
  providers,
  appSettings,
  saveStatus,
  onUpdate,
}: AiChatDefaultsSectionProps) {
  const { t, locale } = useApp();

  return (
    <section
      className="rounded-xl border p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareText
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <h3 className="text-sm font-semibold">{t("chatDefaultsTitle")}</h3>
            <SaveStatusBadge status={saveStatus} />
          </div>
          <p
            className="mt-0.5 text-xs"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("chatDefaultsSubtitle")}
          </p>
        </div>

        <Link
          href="/chat"
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-opacity hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          <span>{t("openChatStudio")}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Model & Assistant Defaults */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label className="block text-xs font-medium">
            {t("chatDefaultModelLabel")}
          </label>
          <select
            value={appSettings.chatDefaultProviderId}
            onChange={(e) =>
              onUpdate(
                { chatDefaultProviderId: e.target.value },
                { immediate: true }
              )
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">{t("roleFallbackChat")}</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.model})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium">
            {t("chatCompareModelLabel")}
          </label>
          <select
            value={appSettings.chatCompareProviderId}
            onChange={(e) =>
              onUpdate(
                { chatCompareProviderId: e.target.value },
                { immediate: true }
              )
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="">{t("chatCompareModelAuto")}</option>
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.model})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium">
            {t("chatDefaultAssistantLabel")}
          </label>
          <select
            value={appSettings.chatDefaultAssistantId}
            onChange={(e) =>
              onUpdate(
                { chatDefaultAssistantId: e.target.value },
                { immediate: true }
              )
            }
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {BUILTIN_ASSISTANT_OPTIONS.map((a) => (
              <option key={a.id} value={a.id}>
                {locale === "vi" ? a.labelVi : a.labelEn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Default Capabilities & Behavior Toggles */}
      <div
        className="rounded-lg border p-3.5 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="text-xs font-semibold"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("chatDefaultToolsTitle")}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.chatDefaultWebSearch}
              onChange={(e) =>
                onUpdate(
                  { chatDefaultWebSearch: e.target.checked },
                  { immediate: true }
                )
              }
              className="accent-[var(--accent)]"
            />
            <Globe className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span>{t("chatDefaultWebSearch")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.chatDefaultUrlContext}
              onChange={(e) =>
                onUpdate(
                  { chatDefaultUrlContext: e.target.checked },
                  { immediate: true }
                )
              }
              className="accent-[var(--accent)]"
            />
            <Link2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span>{t("chatDefaultUrlContext")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.chatDefaultCodeExecution}
              onChange={(e) =>
                onUpdate(
                  { chatDefaultCodeExecution: e.target.checked },
                  { immediate: true }
                )
              }
              className="accent-[var(--accent)]"
            />
            <Terminal className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span>{t("chatDefaultCodeExecution")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.chatDefaultWorkspaceTools}
              onChange={(e) =>
                onUpdate(
                  { chatDefaultWorkspaceTools: e.target.checked },
                  { immediate: true }
                )
              }
              className="accent-[var(--accent)]"
            />
            <Wrench className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span>{t("chatDefaultWorkspaceTools")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.chatUseLearnerProfile}
              onChange={(e) =>
                onUpdate(
                  { chatUseLearnerProfile: e.target.checked },
                  { immediate: true }
                )
              }
              className="accent-[var(--accent)]"
            />
            <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span>{t("chatUseLearnerProfile")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={appSettings.chatAutoTitle}
              onChange={(e) =>
                onUpdate(
                  { chatAutoTitle: e.target.checked },
                  { immediate: true }
                )
              }
              className="accent-[var(--accent)]"
            />
            <span>{t("chatAutoTitleLabel")}</span>
          </label>
        </div>
      </div>

      {/* Global System Prompt */}
      <div className="space-y-1.5">
        <label className="block text-xs font-medium">
          {t("chatGlobalSystemPromptLabel")}
        </label>
        <textarea
          rows={3}
          maxLength={4000}
          value={appSettings.chatGlobalSystemPrompt}
          onChange={(e) =>
            onUpdate({ chatGlobalSystemPrompt: e.target.value })
          }
          placeholder={t("chatGlobalSystemPromptPlaceholder")}
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none resize-y"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("chatGlobalSystemPromptHint")}
        </p>
      </div>
    </section>
  );
}
