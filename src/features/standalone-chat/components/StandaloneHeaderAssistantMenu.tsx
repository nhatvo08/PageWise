"use client";

import React from "react";
import { Bot, Check, ChevronDown, Settings, Sparkles } from "lucide-react";
import type { ChatAssistantItem } from "../types";

export function HeaderAssistantMenu({
  locale,
  assistants,
  selectedAssistantId,
  activeAssistant,
  assistantMenuOpen,
  assistantMenuRef,
  onToggleMenu,
  onSelectAssistant,
  onOpenManageAssistants,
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
  onOpenManageAssistants?: () => void;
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
                    backgroundColor: isSelected ? "var(--accent-soft)" : undefined,
                  }}
                >
                  <div className="min-w-0">
                    <div
                      className="truncate text-xs font-medium flex items-center gap-1.5"
                      style={{
                        color: isSelected ? "var(--accent)" : "var(--text-primary)",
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
          {onOpenManageAssistants && (
            <div
              className="mt-1.5 border-t pt-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => {
                  onCloseMenu();
                  onOpenManageAssistants();
                }}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{ color: "var(--accent)" }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Settings className="h-3.5 w-3.5" />
                  <span>
                    {locale === "vi" ? "Quản lý Trợ lý AI..." : "Manage AI Assistants..."}
                  </span>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
