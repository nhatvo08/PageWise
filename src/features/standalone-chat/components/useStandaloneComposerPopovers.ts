"use client";

import type React from "react";
import { useEffect, useState } from "react";
import { usePopoverKeyboardNav, useSkillPillInput } from "@/features/chat";
import { searchWorkspaceRefsApi } from "../api";
import type { StandaloneSlashCommand } from "../presets";
import type { WorkspaceRefItem } from "../types";

function useStandaloneComposerEffects(params: {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  toolsMenuRef: React.RefObject<HTMLDivElement | null>;
  draftText: string;
  centered: boolean;
  plusOpen: boolean;
  toolsOpen: boolean;
  mentionOpen: boolean;
  mentionQuery: string;
  setPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setToolsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setToolsOpenAdvanced: React.Dispatch<React.SetStateAction<boolean>>;
  setMentionResults: React.Dispatch<React.SetStateAction<WorkspaceRefItem[]>>;
}) {
  const {
    textareaRef,
    plusMenuRef,
    toolsMenuRef,
    draftText,
    centered,
    plusOpen,
    toolsOpen,
    mentionOpen,
    mentionQuery,
    setPlusOpen,
    setToolsOpen,
    setToolsOpenAdvanced,
    setMentionResults,
  } = params;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(200, Math.max(centered ? 56 : 44, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [draftText, centered, textareaRef]);

  useEffect(() => {
    if (!plusOpen && !toolsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (plusOpen && plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusOpen(false);
      }
      if (toolsOpen && toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setToolsOpen(false);
        setToolsOpenAdvanced(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPlusOpen(false);
        setToolsOpen(false);
        setToolsOpenAdvanced(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [plusOpen, toolsOpen, plusMenuRef, toolsMenuRef, setPlusOpen, setToolsOpen, setToolsOpenAdvanced]);

  useEffect(() => {
    if (!mentionOpen) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchWorkspaceRefsApi(mentionQuery).then((res) => {
        if (!cancelled) setMentionResults(res);
      });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mentionOpen, mentionQuery, setMentionResults]);
}

export function useStandaloneComposerPopovers(params: {
  input: string;
  centered: boolean;
  slashCommands: readonly StandaloneSlashCommand[];
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  toolsMenuRef: React.RefObject<HTMLDivElement | null>;
  onInputChange: (val: string) => void;
  onAddWorkspaceRef: (ref: WorkspaceRefItem) => void;
}) {
  const {
    input,
    centered,
    slashCommands,
    textareaRef,
    plusMenuRef,
    toolsMenuRef,
    onInputChange,
    onAddWorkspaceRef,
  } = params;

  const [plusOpen, setPlusOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsOpenAdvanced, setToolsOpenAdvanced] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionResults, setMentionResults] = useState<WorkspaceRefItem[]>([]);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashPickerOpen, setSlashPickerOpen] = useState(false);

  const skillInput = useSkillPillInput({
    input,
    commands: slashCommands,
    onInputChange,
    slashDismissed: slashDismissed || mentionOpen,
    forceOpen: slashPickerOpen && !mentionOpen,
  });

  const handleSelectSlashCommand = (command: string) => {
    setSlashDismissed(true);
    setSlashPickerOpen(false);
    skillInput.attachCommand(command);
    textareaRef.current?.focus();
  };

  const handleSelectMention = (ref: WorkspaceRefItem) => {
    onAddWorkspaceRef(ref);
    const cleaned = skillInput.draftText.replace(/(?:^|\s)@[^\s@]*$/, " ").trimStart();
    skillInput.setDraftText(cleaned);
    setMentionOpen(false);
    setMentionQuery("");
    textareaRef.current?.focus();
  };

  const hasSlashMenu = !mentionOpen && skillInput.slashMatches.length > 0;
  const slashNav = usePopoverKeyboardNav({
    isOpen: hasSlashMenu,
    itemCount: skillInput.slashMatches.length,
    resetKey: `${skillInput.slashQuery ?? ""}:${slashPickerOpen ? "1" : "0"}`,
    onSelectIndex: (idx) => {
      const chosen = skillInput.slashMatches[idx];
      if (chosen) handleSelectSlashCommand(chosen.command);
    },
    onClose: () => {
      setSlashDismissed(true);
      setSlashPickerOpen(false);
    },
  });

  const mentionNav = usePopoverKeyboardNav({
    isOpen: mentionOpen,
    itemCount: mentionResults.length,
    resetKey: mentionQuery,
    onSelectIndex: (idx) => {
      const chosen = mentionResults[idx];
      if (chosen) handleSelectMention(chosen);
    },
    onClose: () => setMentionOpen(false),
  });

  const handlePopoverKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (hasSlashMenu && slashNav.handleKeyDown(e)) return true;
    if (mentionOpen && mentionNav.handleKeyDown(e)) return true;
    return false;
  };

  const handleDraftChange = (val: string) => {
    setSlashDismissed(false);
    if (slashPickerOpen && !val.includes("/")) setSlashPickerOpen(false);
    skillInput.setDraftText(val);
    const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(val);
    if (atMatch) {
      setMentionOpen(true);
      setMentionQuery(atMatch[1]);
      setSlashPickerOpen(false);
    } else if (mentionOpen) {
      setMentionOpen(false);
    }
  };

  useStandaloneComposerEffects({
    textareaRef,
    plusMenuRef,
    toolsMenuRef,
    draftText: skillInput.draftText,
    centered,
    plusOpen,
    toolsOpen,
    mentionOpen,
    mentionQuery,
    setPlusOpen,
    setToolsOpen,
    setToolsOpenAdvanced,
    setMentionResults,
  });

  return {
    plusOpen,
    setPlusOpen,
    toolsOpen,
    setToolsOpen,
    toolsOpenAdvanced,
    setToolsOpenAdvanced,
    mentionOpen,
    setMentionOpen,
    mentionResults,
    setSlashDismissed,
    slashPickerOpen,
    setSlashPickerOpen,
    skillInput,
    slashNav,
    mentionNav,
    handleSelectSlashCommand,
    handleSelectMention,
    handlePopoverKeyDown,
    handleDraftChange,
  };
}
