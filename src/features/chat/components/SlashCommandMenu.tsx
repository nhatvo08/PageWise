"use client";

import React from "react";
import { SLASH_COMMANDS, type SlashCommandDef } from "../slash-commands";
import type { PopoverInteractionSource } from "../hooks/usePopoverKeyboardNav";
import { filterAndRankSlashCommands } from "../slash-palette-utils";
import { CategorizedSlashMenu } from "./CategorizedSlashMenu";

export function filterSlashCommands(
  query: string,
  commands: readonly SlashCommandDef[] = SLASH_COMMANDS
): SlashCommandDef[] {
  return filterAndRankSlashCommands({
    commands,
    query,
    attachedCommands: [],
  });
}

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
