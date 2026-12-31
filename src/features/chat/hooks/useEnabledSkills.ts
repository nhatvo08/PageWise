"use client";

import { useEffect, useState } from "react";
import { BUILTIN_SKILL_PRESETS, type ChatSkillItem } from "../skills-presets";

function fallbackBuiltInSkills(): ChatSkillItem[] {
  return BUILTIN_SKILL_PRESETS.map((s) => ({
    ...s,
    isBuiltIn: true,
    isCustomized: false,
    enabled: true,
    scope: "global" as const,
    projectId: null,
    createdAt: 0,
    updatedAt: 0,
  }));
}

/**
 * Fetches enabled PageWise chat skills for slash command autocompletion in Reader & Course chats,
 * initializing immediately with built-in presets (including `/grill-me`).
 */
export function useEnabledSkills(): ChatSkillItem[] {
  const [skills, setSkills] = useState<ChatSkillItem[]>(fallbackBuiltInSkills);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void fetch("/api/chat/skills?includeDisabled=0")
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { skills?: ChatSkillItem[] } | null) => {
          if (!cancelled && Array.isArray(d?.skills)) {
            setSkills(d.skills);
          }
        })
        .catch(() => {});
    };
    load();
    window.addEventListener("pagewise:plugins-changed", load);
    return () => {
      cancelled = true;
      window.removeEventListener("pagewise:plugins-changed", load);
    };
  }, []);

  return skills;
}
