"use client";

import React from "react";
import { Command, HelpCircle, Sparkles, X } from "lucide-react";
import { extractLeadingSkillTokens } from "../skill-tokens";
import type { SkillPillCommandOption } from "../hooks/useSkillPillInput";

export interface AttachedSkillPillItem {
  command: string;
  meta?: SkillPillCommandOption;
}

export interface ActiveSkillPillsBarProps {
  pills: readonly AttachedSkillPillItem[];
  locale: "vi" | "en";
  onRemove: (command: string) => void;
  compact?: boolean;
}

function PillIcon({ command, isSkill }: { command: string; isSkill?: boolean }) {
  if (command === "/grill-me") return <HelpCircle className="h-3 w-3 shrink-0" />;
  if (isSkill) return <Sparkles className="h-3 w-3 shrink-0" />;
  return <Command className="h-3 w-3 shrink-0" />;
}

/**
 * Interactive attached `/skill` & `/command` pills rendered inside chat composers.
 */
export const ActiveSkillPillsBar = React.memo(function ActiveSkillPillsBar({
  pills,
  locale,
  onRemove,
  compact = false,
}: ActiveSkillPillsBarProps) {
  if (pills.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "px-2 pt-2" : "mb-1.5 px-1"}`}>
      {pills.map(({ command, meta }) => {
        const isGrillMe = command === "/grill-me";
        const isSkill = Boolean(meta?.isSkill || meta?.skillSlug || isGrillMe);
        const label = meta
          ? locale === "vi"
            ? meta.labelVi
            : meta.labelEn
          : undefined;
        const desc = meta
          ? locale === "vi"
            ? meta.descVi
            : meta.descEn
          : undefined;

        return (
          <span
            key={command}
            title={desc || label || command}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-colors"
            style={{
              backgroundColor: isGrillMe
                ? "rgba(16,185,129,0.12)"
                : "var(--accent-soft)",
              borderColor: isGrillMe
                ? "rgba(16,185,129,0.35)"
                : "color-mix(in srgb, var(--accent) 35%, transparent)",
              color: isGrillMe ? "#059669" : "var(--accent)",
            }}
          >
            <PillIcon command={command} isSkill={isSkill} />
            <span className="font-mono font-semibold">{command}</span>
            {label && !compact && (
              <span className="max-w-[140px] truncate opacity-80 font-normal">
                {label}
              </span>
            )}
            <button
              type="button"
              onClick={() => onRemove(command)}
              aria-label={
                locale === "vi" ? `Bỏ ${command}` : `Remove ${command}`
              }
              className="ml-0.5 rounded-full p-0.5 cursor-pointer opacity-70 hover:opacity-100 hover:bg-black/10 transition-opacity"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
    </div>
  );
});

export interface UserSkillMessageBodyProps {
  content: string;
  /** "surface" for neutral bubbles (Standalone), "on-accent" for accent bubbles (Reader/Course) */
  variant?: "surface" | "on-accent";
  className?: string;
}

/**
 * Renders user message content with leading `/skill` and `/command` tokens displayed
 * as crisp Antigravity-style pill badges instead of verbose raw prompt text.
 */
export const UserSkillMessageBody = React.memo(function UserSkillMessageBody({
  content,
  variant = "surface",
  className = "whitespace-pre-wrap break-words leading-relaxed",
}: UserSkillMessageBodyProps) {
  const { commands, body } = extractLeadingSkillTokens(content);

  if (commands.length === 0) {
    return <div className={className}>{content}</div>;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {commands.map((cmd) => {
          const isGrillMe = cmd === "/grill-me";
          const pillStyle =
            variant === "on-accent"
              ? {
                  backgroundColor: "rgba(255,255,255,0.2)",
                  borderColor: "rgba(255,255,255,0.3)",
                  color: "inherit",
                }
              : isGrillMe
                ? {
                    backgroundColor: "rgba(16,185,129,0.12)",
                    borderColor: "rgba(16,185,129,0.35)",
                    color: "#059669",
                  }
                : {
                    backgroundColor: "var(--accent-soft)",
                    borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
                    color: "var(--accent)",
                  };

          return (
            <span
              key={cmd}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-mono font-semibold"
              style={pillStyle}
            >
              <PillIcon command={cmd} isSkill={isGrillMe} />
              <span>{cmd}</span>
            </span>
          );
        })}
      </div>
      {body && <div className={className}>{body}</div>}
    </div>
  );
});
