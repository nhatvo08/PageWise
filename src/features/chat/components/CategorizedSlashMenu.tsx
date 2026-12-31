"use client";

import React, { useEffect, useMemo, useRef } from "react";
import {
  BookOpen,
  Command,
  Compass,
  HelpCircle,
  Puzzle,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { PopoverInteractionSource } from "../hooks/usePopoverKeyboardNav";
import {
  groupSlashPaletteItems,
  type SlashPaletteGroupId,
  type SlashPaletteItemLike,
} from "../slash-palette-utils";

export interface CategorizedSlashMenuProps<T extends SlashPaletteItemLike> {
  /** Must already be in grouped visual order (as returned by useSkillPillInput.slashMatches) */
  items: readonly T[];
  locale: "vi" | "en";
  activeIndex: number;
  interactionSource?: PopoverInteractionSource;
  listboxId?: string;
  maxHeightClass?: string;
  compact?: boolean;
  onSelect: (item: T) => void;
  onItemPointerMove?: (index: number) => void;
  onClose?: () => void;
}

function GroupIcon({ groupId }: { groupId: SlashPaletteGroupId }) {
  switch (groupId) {
    case "skills":
      return <Sparkles className="h-2.5 w-2.5 shrink-0" />;
    case "workflow":
      return <Compass className="h-2.5 w-2.5 shrink-0" />;
    case "learning":
      return <BookOpen className="h-2.5 w-2.5 shrink-0" />;
    case "tools":
      return <Wrench className="h-2.5 w-2.5 shrink-0" />;
    case "custom":
      return <Puzzle className="h-2.5 w-2.5 shrink-0" />;
  }
}

export function CategorizedSlashMenu<T extends SlashPaletteItemLike>({
  items,
  locale,
  activeIndex,
  interactionSource = "keyboard",
  listboxId = "pw-slash-palette",
  maxHeightClass = "max-h-64",
  compact = false,
  onSelect,
  onItemPointerMove,
  onClose,
}: CategorizedSlashMenuProps<T>) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const groups = useMemo(() => groupSlashPaletteItems(items), [items]);
  const totalCount = useMemo(
    () => groups.reduce((acc, g) => acc + g.items.length, 0),
    [groups]
  );

  const clampedIndex =
    totalCount > 0 ? Math.max(0, Math.min(activeIndex, totalCount - 1)) : 0;

  // Auto-scroll active option into view strictly on keyboard navigation
  useEffect(() => {
    if (interactionSource !== "keyboard") return;
    if (totalCount === 0) return;
    const el = optionRefs.current[clampedIndex];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [clampedIndex, interactionSource, totalCount]);

  if (totalCount === 0) return null;

  let runningIdx = 0;

  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-40 rounded-2xl border shadow-xl overflow-hidden text-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-[10.5px] font-semibold"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <Command className="h-3 w-3 shrink-0" />
          <span className="truncate">
            {locale === "vi"
              ? "Skills & Lệnh nhanh (↑↓ chọn · Enter/Tab gắn · Home/End)"
              : "Skills & Commands (↑↓ navigate · Enter/Tab attach)"}
          </span>
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer opacity-70 hover:opacity-100 shrink-0 ml-2"
          >
            Esc
          </button>
        )}
      </div>

      <div
        id={listboxId}
        role="listbox"
        aria-label={locale === "vi" ? "Danh sách Skills và lệnh" : "Skills and slash commands"}
        aria-activedescendant={`${listboxId}-opt-${clampedIndex}`}
        className={`${maxHeightClass} overflow-y-auto pw-chat-scroll-subtle p-1.5 space-y-2`}
      >
        {groups.map((group) => (
          <div key={group.id} role="group" aria-label={locale === "vi" ? group.labelVi : group.labelEn}>
            <div
              className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider select-none"
              style={{ color: "var(--text-muted)" }}
            >
              <span className="inline-flex items-center gap-1">
                <GroupIcon groupId={group.id} />
                <span>{locale === "vi" ? group.labelVi : group.labelEn}</span>
              </span>
              <span className="opacity-70">{group.items.length}</span>
            </div>

            <div className="space-y-0.5">
              {group.items.map((cmd) => {
                const flatIdx = runningIdx++;
                const isActive = flatIdx === clampedIndex;
                const isGrillMe = cmd.command === "/grill-me";
                const isSkill = Boolean(cmd.isSkill || cmd.skillSlug || isGrillMe);
                const desc = locale === "vi" ? cmd.descVi : cmd.descEn;

                return (
                  <button
                    key={cmd.id}
                    ref={(el) => {
                      optionRefs.current[flatIdx] = el;
                    }}
                    id={`${listboxId}-opt-${flatIdx}`}
                    role="option"
                    aria-selected={isActive}
                    type="button"
                    onMouseMove={() => onItemPointerMove?.(flatIdx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(cmd);
                    }}
                    className={`w-full flex items-start gap-2 rounded-xl ${
                      compact ? "px-2.5 py-1.5" : "px-3 py-2"
                    } text-left cursor-pointer transition-colors`}
                    style={{
                      color: "var(--text-primary)",
                      backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                    }}
                  >
                    <span
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold shrink-0 rounded px-1.5 py-0.5"
                      style={{
                        backgroundColor: isGrillMe
                          ? "rgba(16,185,129,0.14)"
                          : isActive
                            ? "var(--bg-elevated)"
                            : "var(--accent-soft)",
                        color: isGrillMe ? "#059669" : "var(--accent)",
                      }}
                    >
                      {isGrillMe ? (
                        <HelpCircle className="h-3 w-3 shrink-0" />
                      ) : isSkill ? (
                        <Sparkles className="h-3 w-3 shrink-0" />
                      ) : null}
                      <span>{cmd.command}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-[11.5px] truncate">
                          {locale === "vi" ? cmd.labelVi : cmd.labelEn}
                        </span>
                        {isSkill && (
                          <span
                            className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide shrink-0"
                            style={{
                              backgroundColor: isGrillMe
                                ? "rgba(16,185,129,0.14)"
                                : "var(--bg-secondary)",
                              color: isGrillMe ? "#059669" : "var(--text-muted)",
                            }}
                          >
                            Skill
                          </span>
                        )}
                      </div>
                      {desc && (
                        <div
                          className="text-[10.5px] truncate mt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {desc}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
