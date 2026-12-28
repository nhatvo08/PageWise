"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Cpu, Gauge, RotateCcw, ShieldCheck, Zap } from "lucide-react";
import {
  WORKSPACE_DOMAIN_CATALOG,
  type AutonomyMode,
  type ContextBudgetSnapshot,
  type WorkspaceDomainId,
} from "@/core";
import { translations } from "@/lib/i18n/translations";
import type { ChatRuntimeOptions } from "../types";

export interface HarnessControlPopoverProps {
  runtimeOptions: ChatRuntimeOptions;
  contextBudget?: ContextBudgetSnapshot;
  locale: "vi" | "en";
  compact?: boolean;
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void;
}

export const HarnessControlPopover = React.memo(function HarnessControlPopover({
  runtimeOptions,
  contextBudget,
  locale,
  compact = false,
  onChangeRuntimeOptions,
}: HarnessControlPopoverProps) {
  const t = translations[locale];
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const disabledSet = new Set<WorkspaceDomainId>(runtimeOptions.disabledDomains ?? []);
  const totalDomains = WORKSPACE_DOMAIN_CATALOG.length;
  const enabledCount = totalDomains - disabledSet.size;
  const autonomyMode: AutonomyMode =
    runtimeOptions.autonomyMode ??
    (runtimeOptions.autoApproveSafeWrites ? "autonomous" : "guided");

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleSetMode = (mode: AutonomyMode) => {
    onChangeRuntimeOptions({
      autonomyMode: mode,
      autoApproveSafeWrites: mode === "autonomous",
    });
  };

  const handleToggleDomain = (id: WorkspaceDomainId) => {
    const next = new Set(disabledSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChangeRuntimeOptions({ disabledDomains: Array.from(next) });
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        title={t.harnessControlLabel}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1 rounded-full border font-medium cursor-pointer transition-colors ${
          compact ? "px-2 py-1 text-[10.5px]" : "px-2.5 py-1 text-xs"
        }`}
        style={{
          backgroundColor:
            autonomyMode === "autonomous" || open ? "var(--accent-soft)" : "transparent",
          borderColor:
            autonomyMode === "autonomous" || open ? "var(--accent)" : "var(--border-subtle)",
          color:
            autonomyMode === "autonomous" || open ? "var(--accent)" : "var(--text-primary)",
        }}
      >
        <span className="sr-only">{t.harnessControlLabel}: </span>
        {autonomyMode === "autonomous" ? (
          <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden @xl:inline">
          {autonomyMode === "autonomous" ? t.harnessModeAutoShort : t.harnessModeGuidedShort}
        </span>
        <span className="font-mono text-[10px]">
          {enabledCount}/{totalDomains}
        </span>
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-1.5 w-80 max-w-[92vw] max-h-[75vh] overflow-y-auto pw-chat-scroll-subtle rounded-2xl border p-3 shadow-xl z-50 space-y-3 text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <Cpu className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>{t.harnessTitle}</span>
            </div>
            {disabledSet.size > 0 && (
              <button
                type="button"
                onClick={() => onChangeRuntimeOptions({ disabledDomains: [] })}
                className="inline-flex items-center gap-1 text-[10.5px] cursor-pointer hover:underline"
                style={{ color: "var(--accent)" }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t.harnessEnableAll}</span>
              </button>
            )}
          </div>

          {/* Autonomy Mode Switcher */}
          <div className="space-y-1.5">
            <div
              className="text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {t.harnessAutonomyHeading}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(["guided", "autonomous"] as const).map((m) => {
                const selected = autonomyMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSetMode(m)}
                    className="rounded-xl border p-2 text-left cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selected ? "var(--accent-soft)" : "var(--bg-secondary)",
                      borderColor: selected ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    <div
                      className="flex items-center gap-1 font-semibold text-[11.5px]"
                      style={{ color: selected ? "var(--accent)" : "var(--text-primary)" }}
                    >
                      {m === "autonomous" ? (
                        <Zap className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{m === "autonomous" ? t.harnessModeAuto : t.harnessModeGuided}</span>
                    </div>
                    <div
                      className="mt-0.5 text-[10px] leading-snug"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {m === "autonomous" ? t.harnessModeAutoDesc : t.harnessModeGuidedDesc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Context Budget Strip */}
          {contextBudget && (
            <div
              className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span>
                  {t.harnessContextBudget}:{" "}
                  <strong className="font-mono">
                    {Math.min(100, Math.round(contextBudget.utilizationRatio * 100))}%
                  </strong>
                </span>
              </span>
              {Boolean(contextBudget.offloadedOutputs) && (
                <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                  {contextBudget.offloadedOutputs} {t.harnessOffloaded}
                </span>
              )}
            </div>
          )}

          {/* 11 Workspace Domain Packs */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t.harnessDomainsHeading} ({enabledCount}/{totalDomains})
              </span>
            </div>
            <div className="space-y-1">
              {WORKSPACE_DOMAIN_CATALOG.map((dom) => {
                const enabled = !disabledSet.has(dom.id);
                return (
                  <button
                    key={dom.id}
                    type="button"
                    onClick={() => handleToggleDomain(dom.id)}
                    className="w-full flex items-start justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{
                      backgroundColor: enabled ? "transparent" : "var(--bg-secondary)",
                      borderColor: enabled ? "var(--border-subtle)" : "transparent",
                      opacity: enabled ? 1 : 0.6,
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[11.5px] truncate">
                        {locale === "vi" ? dom.labelVi : dom.labelEn}
                      </div>
                      <div
                        className="text-[10px] line-clamp-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {locale === "vi" ? dom.descVi : dom.descEn}
                      </div>
                    </div>
                    <span
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: enabled ? "var(--accent)" : "transparent",
                        borderColor: enabled ? "var(--accent)" : "var(--border-strong)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      {enabled && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
