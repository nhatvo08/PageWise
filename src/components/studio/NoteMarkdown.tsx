"use client";

import React from "react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";

interface NoteMarkdownProps {
  content: string;
  onNavigate?: (unitIndex: number) => void;
  compact?: boolean;
  className?: string;
}

export const NoteMarkdown = React.memo(function NoteMarkdown({
  content,
  onNavigate,
  compact = false,
  className = "",
}: NoteMarkdownProps) {
  return (
    <RichMarkdown
      content={content}
      enableUnitLinks
      onNavigateUnit={onNavigate}
      enableRichBlocks
      className={`reader-prose ${
        compact ? "text-xs leading-relaxed" : "text-[13.5px] leading-relaxed"
      } ${className}`}
    />
  );
});
