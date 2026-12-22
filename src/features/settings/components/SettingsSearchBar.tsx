"use client";

import { useEffect, useRef } from "react";
import { ListFilter, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { SettingTier } from "@/core";
import { getEffectiveKeybindings, matchesShortcut } from "../appearance-keybindings-types";
import { usePreferences } from "./SettingsRuntime";

export function SettingsSearchBar({ query, tier, modified, count, setQuery, setTier, toggle, clear }: {
  query: string; tier: SettingTier | "all"; modified: boolean; count: number;
  setQuery: (query: string) => void; setTier: (tier: SettingTier | "all") => void;
  toggle: () => void; clear: () => void;
}) {
  const { t } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const shortcut = getEffectiveKeybindings(usePreferences().keybindingsMap).focusSettingsSearch;
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (!matchesShortcut(e, shortcut)) return;
      e.preventDefault();
      input.current?.select();
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [shortcut]);

  return (
    <div className="flex flex-wrap gap-2 text-[13px]">
      <div className="relative w-full sm:w-auto sm:min-w-48 sm:flex-1">
        <Search className="absolute left-3.5 top-3 text-text-muted" size={17} />
        <input ref={input} value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === "Escape") clear(); }}
          placeholder={t("settingsSearch")} aria-label={t("settingsSearch")}
          className="h-10 w-full rounded-xl border border-border-subtle bg-bg-elevated pl-10 pr-12 focus:border-accent focus:ring-2 focus:ring-accent-soft outline-none" />
        {query ? <button type="button" aria-label={t("settingsClear")} className="absolute right-2 top-1 p-2"
          onClick={() => { setQuery(""); input.current?.focus(); }}><X size={16} /></button> :
          <kbd className="hidden sm:block absolute right-3 top-2.5 rounded border border-border-subtle px-1.5 text-xs text-text-muted">{shortcut}</kbd>}
      </div>
      <select aria-label={t("settingsTier")} value={tier} onChange={e => setTier(e.target.value as typeof tier)}
        className="flex-1 sm:flex-none rounded-xl border border-border-subtle bg-bg-elevated px-3 h-10">
        <option value="all">{t("settingsAll")}</option>
        <option value="basic">{t("settingsBasic")}</option>
        <option value="advanced">{t("settingsAdvanced")}</option>
        <option value="expert">{t("settingsExpert")}</option>
      </select>
      <button type="button" aria-pressed={modified} onClick={toggle}
        className="inline-flex items-center gap-2 px-3 h-10 rounded-xl border border-border-subtle bg-bg-elevated hover:bg-bg-hover aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent">
        <ListFilter size={16} />{t("settingsModified")}<span className="font-semibold tabular-nums">{count}</span>
      </button>
    </div>
  );
}
