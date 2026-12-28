"use client";

import React from "react";
import { Check, Columns2, Plus, SlidersHorizontal, Sparkles } from "lucide-react";
import type { ProviderRow } from "@/features/settings";

interface ModelPickerProps {
  locale: 'vi' | 'en';
  providers: ProviderRow[];
  selectedProviderId: string;
  onSelectProvider: (id: string) => void;
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onToggleCompareMode: () => void;
  compareMode: boolean;
  compareProviderId: string;
  onSelectCompareProvider: (id: string) => void;
  onEditActiveProvider: () => void;
  onOpenNewProvider: () => void;
}

export function ModelPicker({
  locale, providers, selectedProviderId, onSelectProvider, setModelMenuOpen,
  onToggleCompareMode, compareMode, compareProviderId, onSelectCompareProvider,
  onEditActiveProvider, onOpenNewProvider,
}: ModelPickerProps) {
  return (
    <div
      className="absolute left-2 @sm:left-0 top-full mt-1.5 w-72 sm:w-80 max-w-[100cqw] max-h-[calc(100dvh-7.5rem)] overflow-y-auto pw-chat-scroll-subtle rounded-2xl border p-1.5 shadow-xl z-40"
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

      <div className="max-h-56 overflow-y-auto pw-chat-scroll-subtle space-y-0.5">
        {providers.length >= 2 && (
          <button
            type="button"
            onClick={() => {
              onSelectProvider("auto");
              setModelMenuOpen(false);
            }}
            className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{
              backgroundColor:
                selectedProviderId === "auto" ? "var(--accent-soft)" : undefined,
            }}
          >
            <div className="min-w-0">
              <div
                className="flex items-center gap-1.5 truncate text-xs font-semibold"
                style={{
                  color:
                    selectedProviderId === "auto"
                      ? "var(--accent)"
                      : "var(--text-primary)",
                }}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>{locale === "vi" ? "Tự động (Smart Router)" : "Auto (Smart Router)"}</span>
              </div>
              <div
                className="truncate text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi"
                  ? "Tự chọn Nhanh / Cân bằng / Chuyên sâu"
                  : "Auto picks Fast / Balanced / Deep tier"}
              </div>
            </div>
            {selectedProviderId === "auto" && (
              <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
            )}
          </button>
        )}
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
              <div className="space-y-0.5 max-h-28 overflow-y-auto pw-chat-scroll-subtle">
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
  );
}
