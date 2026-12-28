"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bot, Check, ChevronDown, Columns2, Download, PanelLeft, PanelRight, SlidersHorizontal,
  Sparkles, Terminal,
} from "lucide-react";
import type { ContextBudgetSnapshot } from "@/core";
import { HarnessControlPopover, type ChatRuntimeOptions } from "@/features/chat";
import type { ProviderRow } from "@/features/settings";
import type { ChatAssistantItem } from "../types";
import { ModelPicker } from "./ModelPicker";

interface StandaloneHeaderProps {
  providers: ProviderRow[];
  selectedProviderId: string;
  compareMode: boolean;
  compareProviderId: string;
  assistants: ChatAssistantItem[];
  selectedAssistantId: string;
  artifactsCount: number;
  artifactsOpen: boolean;
  sandboxOpen: boolean;
  sandboxFileCount: number;
  runtimeOptions: ChatRuntimeOptions;
  contextBudget?: ContextBudgetSnapshot;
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
  onToggleSandbox: () => void;
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void;
  onOpenSettings: () => void;
}

function HeaderModelSelector({
  locale,
  providers,
  selectedProviderId,
  activeProvider,
  compareMode,
  compareProvider,
  compareProviderId,
  modelMenuOpen,
  setModelMenuOpen,
  modelMenuRef,
  onToggleMenu,
  onSelectProvider,
  onToggleCompareMode,
  onSelectCompareProvider,
  onEditActiveProvider,
  onOpenNewProvider,
}: {
  locale: "vi" | "en";
  providers: ProviderRow[];
  selectedProviderId: string;
  activeProvider: ProviderRow | null;
  compareMode: boolean;
  compareProvider: ProviderRow | null;
  compareProviderId: string;
  modelMenuOpen: boolean;
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  modelMenuRef: React.RefObject<HTMLDivElement | null>;
  onToggleMenu: () => void;
  onSelectProvider: (id: string) => void;
  onToggleCompareMode: () => void;
  onSelectCompareProvider: (id: string) => void;
  onEditActiveProvider: () => void;
  onOpenNewProvider: () => void;
}) {
  return (
    <div ref={modelMenuRef} className="@sm:relative min-w-0">
      <button
        type="button"
        aria-expanded={modelMenuOpen}
        onClick={onToggleMenu}
        className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold cursor-pointer transition-colors hover:bg-[var(--bg-elevated)] min-w-0 max-w-full overflow-hidden"
        style={{ color: "var(--text-primary)" }}
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedProviderId === "auto"
            ? locale === "vi"
              ? "Auto · Smart Router"
              : "Auto · Smart Router"
            : activeProvider
              ? activeProvider.model
              : locale === "vi"
                ? "Chọn AI Model"
                : "Select Model"}
        </span>
        {selectedProviderId !== "auto" && activeProvider && (
          <span
            className="hidden @2xl:inline min-w-0 shrink truncate text-xs font-normal max-w-[110px]"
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
            <span className="hidden @3xl:inline max-w-[90px] truncate">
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
        <ModelPicker {...{
          locale, providers, selectedProviderId, onSelectProvider, setModelMenuOpen,
          onToggleCompareMode, compareMode, compareProviderId, onSelectCompareProvider,
          onEditActiveProvider, onOpenNewProvider,
        }} />
      )}
    </div>
  );
}

function HeaderAssistantMenu({
  locale,
  assistants,
  selectedAssistantId,
  activeAssistant,
  assistantMenuOpen,
  assistantMenuRef,
  onToggleMenu,
  onSelectAssistant,
  onCloseMenu,
}: {
  locale: "vi" | "en";
  assistants: ChatAssistantItem[];
  selectedAssistantId: string;
  activeAssistant: ChatAssistantItem | null;
  assistantMenuOpen: boolean;
  assistantMenuRef: React.RefObject<HTMLDivElement | null>;
  onToggleMenu: () => void;
  onSelectAssistant: (id: string) => void;
  onCloseMenu: () => void;
}) {
  return (
    <div ref={assistantMenuRef} className="@lg:relative">
      <button
        type="button"
        aria-expanded={assistantMenuOpen}
        onClick={onToggleMenu}
        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-elevated)]"
        style={{
          backgroundColor: "transparent",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={locale === "vi" ? "Chọn Trợ lý AI" : "Select Assistant"}
      >
        <Bot className="h-3.5 w-3.5 opacity-75" />
        <span className="sr-only @lg:not-sr-only @lg:max-w-[140px] @lg:truncate">
          {activeAssistant?.name || (locale === "vi" ? "Trợ lý" : "Assistant")}
        </span>
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>

      {assistantMenuOpen && (
        <div
          className="absolute right-2 @lg:right-0 top-full mt-1.5 w-64 max-w-[95cqw] max-h-[calc(100dvh-7.5rem)] overflow-y-auto pw-chat-scroll-subtle rounded-2xl border p-1.5 shadow-xl z-40"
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
          <div className="max-h-64 overflow-y-auto pw-chat-scroll-subtle space-y-0.5">
            {assistants.map((a) => {
              const isSelected = a.id === selectedAssistantId;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onSelectAssistant(a.id);
                    onCloseMenu();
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
  );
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
  sandboxOpen,
  sandboxFileCount,
  runtimeOptions,
  contextBudget,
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
  onToggleSandbox,
  onChangeRuntimeOptions,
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
      className="@container relative z-20 flex items-center justify-between gap-2 px-3 sm:px-4 h-12 shrink-0"
      style={{ backgroundColor: "transparent" }}
    >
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

        <HeaderModelSelector
          locale={locale}
          providers={providers}
          selectedProviderId={selectedProviderId}
          activeProvider={activeProvider}
          compareMode={compareMode}
          compareProvider={compareProvider}
          compareProviderId={compareProviderId}
          modelMenuOpen={modelMenuOpen}
          setModelMenuOpen={setModelMenuOpen}
          modelMenuRef={modelMenuRef}
          onToggleMenu={() => {
            setModelMenuOpen((v) => !v);
            setAssistantMenuOpen(false);
          }}
          onSelectProvider={onSelectProvider}
          onToggleCompareMode={onToggleCompareMode}
          onSelectCompareProvider={onSelectCompareProvider}
          onEditActiveProvider={onEditActiveProvider}
          onOpenNewProvider={onOpenNewProvider}
        />
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <HeaderAssistantMenu
          locale={locale}
          assistants={assistants}
          selectedAssistantId={selectedAssistantId}
          activeAssistant={activeAssistant}
          assistantMenuOpen={assistantMenuOpen}
          assistantMenuRef={assistantMenuRef}
          onToggleMenu={() => {
            setAssistantMenuOpen((v) => !v);
            setModelMenuOpen(false);
          }}
          onSelectAssistant={onSelectAssistant}
          onCloseMenu={() => setAssistantMenuOpen(false)}
        />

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

        <HarnessControlPopover
          runtimeOptions={runtimeOptions}
          contextBudget={contextBudget}
          locale={locale}
          onChangeRuntimeOptions={onChangeRuntimeOptions}
        />

        <button
          type="button"
          title="Sandbox"
          aria-label="Sandbox"
          aria-expanded={sandboxOpen}
          onClick={onToggleSandbox}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor: sandboxOpen
              ? "var(--accent-soft)"
              : "transparent",
            borderColor: sandboxOpen
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: sandboxOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          <Terminal className="h-3.5 w-3.5" />
          <span className="hidden @xl:inline">
            Sandbox{sandboxFileCount > 0 ? " (" + sandboxFileCount + ")" : ""}
          </span>
        </button>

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
          <span className="hidden @xl:inline">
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
