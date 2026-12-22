"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  Columns2,
  Download,
  PanelLeft,
  PanelRight,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { ProviderRow } from "@/features/settings";
import type { ChatAssistantItem } from "../types";

interface StandaloneHeaderProps {
  providers: ProviderRow[];
  selectedProviderId: string;
  compareMode: boolean;
  compareProviderId: string;
  assistants: ChatAssistantItem[];
  selectedAssistantId: string;
  artifactsCount: number;
  artifactsOpen: boolean;
  hasMessages: boolean;
  locale: "vi" | "en";
  onToggleSidebar: () => void;
  onSelectProvider: (id: string) => void;
  onToggleCompareMode: () => void;
  onSelectCompareProvider: (id: string) => void;
  onSelectAssistant: (id: string) => void;
  onOpenNewProvider: () => void;
  onEditActiveProvider: () => void;
  onExportMarkdown: () => void;
  onToggleArtifacts: () => void;
  onOpenSettings: () => void;
}

export const StandaloneHeader = React.memo(function StandaloneHeader({
  providers,
  selectedProviderId,
  compareMode,
  compareProviderId,
  assistants,
  selectedAssistantId,
  artifactsCount,
  artifactsOpen,
  hasMessages,
  locale,
  onToggleSidebar,
  onSelectProvider,
  onToggleCompareMode,
  onSelectCompareProvider,
  onSelectAssistant,
  onOpenNewProvider,
  onEditActiveProvider,
  onExportMarkdown,
  onToggleArtifacts,
  onOpenSettings,
}: StandaloneHeaderProps) {
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [assistantMenuOpen, setAssistantMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const assistantMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!modelMenuOpen && !assistantMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (modelMenuOpen && modelMenuRef.current && !modelMenuRef.current.contains(target)) {
        setModelMenuOpen(false);
      }
      if (
        assistantMenuOpen &&
        assistantMenuRef.current &&
        !assistantMenuRef.current.contains(target)
      ) {
        setAssistantMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModelMenuOpen(false);
        setAssistantMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [modelMenuOpen, assistantMenuOpen]);

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) ?? providers[0] ?? null;
  const compareProvider =
    providers.find((p) => p.id === compareProviderId) ?? providers[0] ?? null;
  const activeAssistant =
    assistants.find((a) => a.id === selectedAssistantId) ?? assistants[0] ?? null;

  return (
    <header
      className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-4 h-12 shrink-0"
      style={{ backgroundColor: "transparent" }}
    >
      {/* Left: Sidebar toggle + Minimal Model Popover */}
      <div className="flex flex-1 items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="rounded-xl p-2 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-secondary)" }}
          title={locale === "vi" ? "Ẩn/Hiện lịch sử" : "Toggle sidebar"}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        {/* Custom Model & Compare Popover */}
        <div ref={modelMenuRef} className="relative min-w-0">
          <button
            type="button"
            onClick={() => {
              setModelMenuOpen((v) => !v);
              setAssistantMenuOpen(false);
            }}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] min-w-0 max-w-full overflow-hidden"
            style={{ color: "var(--text-primary)" }}
          >
            <span className="min-w-0 flex-1 truncate">
              {activeProvider
                ? activeProvider.model
                : locale === "vi"
                  ? "Chọn AI Model"
                  : "Select Model"}
            </span>
            {activeProvider && (
              <span
                className="hidden sm:inline min-w-0 shrink truncate text-xs font-normal max-w-[110px]"
                style={{ color: "var(--text-muted)" }}
              >
                {activeProvider.name}
              </span>
            )}
            {compareMode && compareProvider && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium shrink-0"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Columns2 className="h-2.5 w-2.5" />
                <span className="hidden md:inline max-w-[90px] truncate">
                  vs {compareProvider.model}
                </span>
              </span>
            )}
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform"
              style={{
                transform: modelMenuOpen ? "rotate(180deg)" : undefined,
              }}
            />
          </button>

          {modelMenuOpen && (
            <div
              className="absolute left-0 top-full mt-1.5 w-72 sm:w-80 rounded-2xl border p-1.5 shadow-xl z-40"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Chọn Model AI" : "Select AI Model"}
              </div>

              <div className="max-h-56 overflow-y-auto space-y-0.5">
                {providers.length === 0 ? (
                  <div
                    className="px-2.5 py-3 text-xs text-center"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {locale === "vi"
                      ? "Chưa cấu hình AI Provider nào"
                      : "No AI providers configured"}
                  </div>
                ) : (
                  providers.map((p) => {
                    const isSelected = p.id === selectedProviderId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectProvider(p.id);
                          setModelMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-secondary)]"
                        style={{
                          backgroundColor: isSelected
                            ? "var(--accent-soft)"
                            : undefined,
                        }}
                      >
                        <div className="min-w-0">
                          <div
                            className="truncate text-xs font-semibold"
                            style={{
                              color: isSelected
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {p.model}
                          </div>
                          <div
                            className="truncate text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {p.name}
                          </div>
                        </div>
                        {isSelected && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Compare mode inside popover */}
              {providers.length >= 2 && (
                <div
                  className="mt-1.5 border-t pt-1.5 space-y-1.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <button
                    type="button"
                    onClick={onToggleCompareMode}
                    className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{
                      color: compareMode
                        ? "var(--accent)"
                        : "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Columns2 className="h-3.5 w-3.5" />
                      <span>
                        {locale === "vi"
                          ? "So sánh 2 Model song song"
                          : "Compare 2 models side-by-side"}
                      </span>
                    </span>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: compareMode
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        color: compareMode
                          ? "var(--accent)"
                          : "var(--text-muted)",
                      }}
                    >
                      {compareMode ? "ON" : "OFF"}
                    </span>
                  </button>

                  {compareMode && (
                    <div className="px-2 pb-1">
                      <div
                        className="text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {locale === "vi" ? "Model B để đối chiếu:" : "Model B:"}
                      </div>
                      <div className="space-y-0.5 max-h-28 overflow-y-auto">
                        {providers
                          .filter((p) => p.id !== selectedProviderId)
                          .map((p) => {
                          const isB = p.id === compareProviderId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => onSelectCompareProvider(p.id)}
                              className="w-full flex items-center justify-between rounded-lg px-2 py-1 text-[11px] text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
                              style={{
                                color: isB
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                                backgroundColor: isB
                                  ? "var(--accent-soft)"
                                  : undefined,
                              }}
                            >
                              <span className="truncate">
                                {p.name} · {p.model}
                              </span>
                              {isB && <Check className="h-3 w-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Provider management actions */}
              <div
                className="mt-1.5 border-t pt-1.5 flex items-center gap-1"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {providers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setModelMenuOpen(false);
                      onEditActiveProvider();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>
                      {locale === "vi" ? "Chỉnh provider" : "Edit provider"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setModelMenuOpen(false);
                    onOpenNewProvider();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                  style={{ color: "var(--accent)" }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {locale === "vi" ? "Thêm provider" : "Add provider"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Assistant Chip Popover + Export + Artifacts */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Assistant Popover */}
        <div ref={assistantMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setAssistantMenuOpen((v) => !v);
              setModelMenuOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
            style={{
              backgroundColor: "transparent",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={locale === "vi" ? "Chọn Trợ lý AI" : "Select Assistant"}
          >
            <Bot className="h-3.5 w-3.5 opacity-75" />
            <span className="max-w-[110px] sm:max-w-[140px] truncate">
              {activeAssistant?.name || (locale === "vi" ? "Trợ lý" : "Assistant")}
            </span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {assistantMenuOpen && (
            <div
              className="absolute right-0 top-full mt-1.5 w-64 rounded-2xl border p-1.5 shadow-xl z-40"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Chế độ Trợ lý" : "Assistant Persona"}
              </div>
              <div className="max-h-64 overflow-y-auto space-y-0.5">
                {assistants.map((a) => {
                  const isSelected = a.id === selectedAssistantId;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        onSelectAssistant(a.id);
                        setAssistantMenuOpen(false);
                      }}
                      className="w-full flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{
                        backgroundColor: isSelected
                          ? "var(--accent-soft)"
                          : undefined,
                      }}
                    >
                      <div className="min-w-0">
                        <div
                          className="truncate text-xs font-medium flex items-center gap-1.5"
                          style={{
                            color: isSelected
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <Sparkles className="h-3 w-3 shrink-0 opacity-70" />
                          <span className="truncate">{a.name}</span>
                        </div>
                        {a.description && (
                          <div
                            className="mt-0.5 line-clamp-1 text-[10.5px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {a.description}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 mt-0.5"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {hasMessages && (
          <button
            type="button"
            onClick={onExportMarkdown}
            className="rounded-xl p-2 cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
            title={locale === "vi" ? "Xuất Markdown (.md)" : "Export Markdown (.md)"}
          >
            <Download className="h-4 w-4" />
          </button>
        )}

          <button
            type="button"
            title="Artifacts"
            aria-label="Artifacts"
            aria-expanded={artifactsOpen}
            onClick={onToggleArtifacts}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: artifactsOpen
                ? "var(--accent-soft)"
                : "transparent",
              borderColor: artifactsOpen
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: artifactsOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            <PanelRight className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              Artifacts{artifactsCount > 0 ? " (" + artifactsCount + ")" : ""}
            </span>
          </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-xl p-2 cursor-pointer transition-colors text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          title={locale === "vi" ? "Tùy chỉnh Chat AI" : "AI Chat Preferences"}
          aria-label={locale === "vi" ? "Tùy chỉnh Chat AI" : "AI Chat Preferences"}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
});
