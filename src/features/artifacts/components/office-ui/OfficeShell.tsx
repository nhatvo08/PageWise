"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react";

export type OfficeAppBrand = "word" | "excel" | "powerpoint";

export const OFFICE_BRANDS: Record<
  OfficeAppBrand,
  { accent: string; soft: string; label: string; short: string }
> = {
  word: { accent: "#2B579A", soft: "rgba(43, 87, 154, 0.14)", label: "Word", short: "W" },
  excel: { accent: "#217346", soft: "rgba(33, 115, 70, 0.14)", label: "Excel", short: "X" },
  powerpoint: { accent: "#D24726", soft: "rgba(210, 71, 38, 0.14)", label: "PowerPoint", short: "P" },
};

export interface OfficeRibbonTab {
  id: string;
  label: string;
  badge?: string;
}

interface OfficeRibbonProps {
  brand: OfficeAppBrand;
  tabs: OfficeRibbonTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  quickAccess?: ReactNode;
  rightSlot?: ReactNode;
  children: ReactNode;
}

export function OfficeRibbon({
  brand,
  tabs,
  activeTab,
  onTabChange,
  collapsed = false,
  onToggleCollapse,
  quickAccess,
  rightSlot,
  children,
}: OfficeRibbonProps) {
  const theme = OFFICE_BRANDS[brand];
  return (
    <div
      className="shrink-0 select-none border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      style={{ ["--office-accent" as string]: theme.accent, ["--office-soft" as string]: theme.soft }}
    >
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] px-2 pt-1">
        <span
          className="mr-1 inline-flex size-5 items-center justify-center rounded text-[11px] font-bold text-white shadow-xs"
          style={{ backgroundColor: theme.accent }}
          title={theme.label}
        >
          {theme.short}
        </span>
        {quickAccess && (
          <div className="mr-1 flex items-center gap-0.5 border-r border-[var(--border-subtle)] pr-1.5">
            {quickAccess}
          </div>
        )}
        <div role="tablist" className="flex flex-wrap items-center gap-0.5">
          {tabs.map(tab => {
            const active = tab.id === activeTab && !collapsed;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onTabChange(tab.id);
                  if (collapsed && onToggleCollapse) onToggleCollapse();
                }}
                className="relative cursor-pointer rounded-t px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-elevated)]"
                style={{
                  color: active ? theme.accent : "var(--text-secondary)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                {tab.label}
                {tab.badge && (
                  <span className="ml-1 rounded bg-[var(--bg-elevated)] px-1 text-[10px] text-[var(--text-muted)]">
                    {tab.badge}
                  </span>
                )}
                {active && (
                  <span
                    className="absolute right-1.5 bottom-0 left-1.5 h-0.5 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />
                )}
              </button>
            );
          })}
        </div>
        <div className="ml-auto flex items-center gap-1 pb-0.5">
          {rightSlot}
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? "Expand ribbon" : "Collapse ribbon"}
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {collapsed ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            </button>
          )}
        </div>
      </div>
      {!collapsed && (
        <div className="flex flex-wrap items-stretch gap-0 overflow-x-auto px-1.5 py-1">
          {children}
        </div>
      )}
    </div>
  );
}

export function OfficeRibbonGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] px-2 last:border-r-0">
      <div className="flex flex-wrap items-center gap-1 py-0.5">{children}</div>
      <div className="pt-0.5 text-center text-[10px] leading-none tracking-wide text-[var(--text-muted)]">
        {label}
      </div>
    </div>
  );
}

interface OfficeStatusBarProps {
  brand: OfficeAppBrand;
  left?: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
  onZoomChange?: (zoom: number) => void;
}

export function OfficeStatusBar({
  brand,
  left,
  center,
  right,
  zoom,
  minZoom = 50,
  maxZoom = 200,
  onZoomChange,
}: OfficeStatusBarProps) {
  const theme = OFFICE_BRANDS[brand];
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] text-[var(--text-secondary)] select-none">
      <div className="flex items-center gap-3">{left}</div>
      {center && <div className="flex items-center gap-2">{center}</div>}
      <div className="flex items-center gap-2">
        {right}
        {zoom !== undefined && onZoomChange && (
          <div className="flex items-center gap-1 border-l border-[var(--border-subtle)] pl-2">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(minZoom, zoom - 10))}
              className="inline-flex size-5 cursor-pointer items-center justify-center rounded hover:bg-[var(--bg-elevated)]"
              title="Zoom out"
            >
              <Minus className="size-3" />
            </button>
            <input
              type="range"
              min={minZoom}
              max={maxZoom}
              step={5}
              value={zoom}
              onChange={e => onZoomChange(Number(e.target.value))}
              className="h-1 w-20 cursor-pointer"
              style={{ accentColor: theme.accent }}
              aria-label="Zoom"
            />
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(maxZoom, zoom + 10))}
              className="inline-flex size-5 cursor-pointer items-center justify-center rounded hover:bg-[var(--bg-elevated)]"
              title="Zoom in"
            >
              <Plus className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(100)}
              className="w-9 cursor-pointer rounded px-1 text-right font-mono text-[11px] hover:bg-[var(--bg-elevated)]"
              title="Reset zoom to 100%"
            >
              {zoom}%
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
