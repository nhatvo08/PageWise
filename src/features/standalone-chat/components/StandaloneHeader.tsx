"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown, Columns2, Download, PanelLeft, PanelRight, Settings, Terminal,
} from "lucide-react";
import type { ContextBudgetSnapshot } from "@/core";
import { HarnessControlPopover, type ChatRuntimeOptions } from "@/features/chat";
import type { ProviderRow } from "@/features/settings";
import type { ChatAssistantItem } from "../types";
import { ModelPicker } from "./ModelPicker";
import { HeaderAssistantMenu } from "./StandaloneHeaderAssistantMenu";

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
  onOpenManageAssistants?: () => void;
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
  onOpenManageAssistants,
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
          onOpenManageAssistants={onOpenManageAssistants}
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
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
});
