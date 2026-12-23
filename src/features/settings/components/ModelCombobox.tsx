"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CuratedModelItem } from "../catalog";
import type { DiscoveredModelOption } from "../types";

interface ModelComboboxProps {
  label: string;
  required?: boolean;
  disabled?: boolean;
  value: string;
  placeholder: string;
  curatedModels: CuratedModelItem[];
  discoveredModels: DiscoveredModelOption[];
  discovering?: boolean;
  discoverError?: string | null;
  onDiscover?: () => void;
  onChange: (value: string, meta?: { contextWindow?: number }) => void;
}

export function ModelCombobox({
  label,
  required,
  disabled,
  value,
  placeholder,
  curatedModels,
  discoveredModels,
  discovering,
  discoverError,
  onDiscover,
  onChange,
}: ModelComboboxProps) {
  const { t } = useApp();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const query = value.trim().toLowerCase();

  const filteredDiscovered = useMemo(() => {
    const list = !query
      ? discoveredModels
      : discoveredModels.filter(
          (m) =>
            m.id.toLowerCase().includes(query) ||
            m.label.toLowerCase().includes(query)
        );
    return list.slice(0, 60);
  }, [discoveredModels, query]);

  const filteredCurated = useMemo(() => {
    const discoveredSet = new Set(discoveredModels.map((m) => m.id));
    const deduped = curatedModels.filter((m) => !discoveredSet.has(m.id));
    if (!query) return deduped;
    return deduped.filter(
      (m) =>
        m.id.toLowerCase().includes(query) ||
        m.label.toLowerCase().includes(query)
    );
  }, [curatedModels, discoveredModels, query]);

  const hasSuggestions =
    filteredDiscovered.length > 0 || filteredCurated.length > 0;

  return (
    <div
      ref={containerRef}
      className="relative min-w-0 space-y-1"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-xs font-medium">
          {label}
          {required ? " *" : ""}
        </label>
        {onDiscover && !disabled && (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              onDiscover();
            }}
            disabled={discovering}
            className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
            style={{ color: "var(--accent)" }}
          >
            {discovering ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
            <span>
              {discovering ? t("fetchingModels") : t("fetchModelsBtn")}
            </span>
          </button>
        )}
      </div>

      <div className="relative">
        <input
          id={inputId}
          required={required}
          disabled={disabled}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border pl-3 pr-8 py-2 text-sm outline-none focus:ring-2 focus:ring-accent/30 font-mono disabled:opacity-50"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
        {!disabled && (curatedModels.length > 0 || discoveredModels.length > 0) && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setOpen((o) => !o)}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label={t("taskToggleModels")}
            aria-expanded={open && hasSuggestions}
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        )}
      </div>

      {discoverError && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {discoverError}
        </p>
      )}

      {open && !disabled && hasSuggestions && (
        <div
          className="absolute z-30 mt-1 w-full max-h-60 overflow-y-auto rounded-lg border shadow-lg py-1"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          {filteredDiscovered.length > 0 && (
            <div>
              <div
                className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("discoveredModelsGroup")} ({discoveredModels.length})
              </div>
              {filteredDiscovered.map((item) => (
                <button
                  key={`api-${item.id}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(item.id);
                    setOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <span className="font-mono truncate">{item.id}</span>
                  {item.ownedBy && (
                    <span
                      className="text-[10px] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {item.ownedBy}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {filteredCurated.length > 0 && (
            <div>
              <div
                className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t("curatedModelsGroup")}
              </div>
              {filteredCurated.map((item) => (
                <button
                  key={`cur-${item.id}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(item.id, { contextWindow: item.contextWindow });
                    setOpen(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-mono truncate">{item.id}</div>
                    {item.label !== item.id && (
                      <div
                        className="text-[11px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.label}
                      </div>
                    )}
                  </div>
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex items-center gap-1 shrink-0">
                      {item.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded px-1.5 py-0.5 text-[10px] uppercase font-medium"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
