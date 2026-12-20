"use client";

import React, { useMemo } from "react";
import { Command } from "lucide-react";
import { SLASH_COMMANDS, type SlashCommandDef } from "../slash-commands";

export function filterSlashCommands(query: string): SlashCommandDef[] {
  const q = query.trim().toLowerCase();
  return SLASH_COMMANDS.filter(
    (c) =>
      !q ||
      c.command.slice(1).includes(q) ||
      c.labelVi.toLowerCase().includes(q) ||
      c.labelEn.toLowerCase().includes(q)
  );
}

interface SlashCommandMenuProps {
  query: string;
  locale: "vi" | "en";
  activeIndex?: number;
  onSelect: (cmd: SlashCommandDef) => void;
  onClose: () => void;
}

export const SlashCommandMenu = React.memo(function SlashCommandMenu({
  query,
  locale,
  activeIndex = 0,
  onSelect,
  onClose,
}: SlashCommandMenuProps) {
  const matches = useMemo(() => filterSlashCommands(query), [query]);

  if (matches.length === 0) return null;

  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-xl border shadow-xl overflow-hidden text-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-2.5 py-1.5 text-[10.5px] font-semibold"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span className="inline-flex items-center gap-1">
          <Command className="h-3 w-3" />
          <span>
            {locale === "vi" ? "Lệnh tắt nhanh (Slash Commands)" : "Slash Commands"}
          </span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer opacity-70 hover:opacity-100"
        >
          Esc
        </button>
      </div>
      <div
        className="max-h-52 overflow-y-auto divide-y"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {matches.map((c, idx) => {
          const isActive = idx === activeIndex % matches.length;
          return (
            <button
              key={c.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(c);
              }}
              className="flex w-full items-start gap-2 px-2.5 py-2 text-left cursor-pointer transition-colors"
              style={{
                color: "var(--text-primary)",
                backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
              }}
            >
              <span
                className="font-mono text-[11px] font-semibold shrink-0 rounded px-1.5 py-0.5"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {c.command}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-medium text-[11.5px] truncate">
                  {locale === "vi" ? c.labelVi : c.labelEn}
                </div>
                <div
                  className="text-[10.5px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? c.descVi : c.descEn}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
});
