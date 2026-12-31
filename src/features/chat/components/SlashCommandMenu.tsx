"use client";

import React from "react";
import type { SlashCommandDef } from "../slash-commands";
import type { PopoverInteractionSource } from "../hooks/usePopoverKeyboardNav";
import { CategorizedSlashMenu } from "./CategorizedSlashMenu";

interface SlashCommandMenuProps {
  matches: readonly SlashCommandDef[];
  locale: "vi" | "en";
  activeIndex?: number;
  interactionSource?: PopoverInteractionSource;
  listboxId?: string;
  onSelect: (cmd: SlashCommandDef) => void;
  onItemPointerMove?: (index: number) => void;
  onClose: () => void;
}

export const SlashCommandMenu = React.memo(function SlashCommandMenu({
  matches,
  locale,
  activeIndex = 0,
  interactionSource = "keyboard",
  listboxId = "pw-reader-slash-menu",
  onSelect,
  onItemPointerMove,
  onClose,
}: SlashCommandMenuProps) {
  return (
    <CategorizedSlashMenu
      items={matches}
      locale={locale}
      activeIndex={activeIndex}
      interactionSource={interactionSource}
      listboxId={listboxId}
      maxHeightClass="max-h-60"
      compact
      onSelect={onSelect}
      onItemPointerMove={onItemPointerMove}
      onClose={onClose}
    />
  );
});
