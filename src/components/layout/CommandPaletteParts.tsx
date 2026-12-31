"use client";

import type React from "react";
import { BookOpen, FolderKanban, Languages, Palette, Sparkles, StickyNote } from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import {
  CURATED_UI_THEMES,
  emitAiSettingsUpdated,
  updateAppSettingsApi,
  type AppAppearanceSettings,
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "@/features/settings";

export function applyPaletteStudioTheme(
  themeId: string,
  uiThemeStudio: UiThemeStudioSettings,
  appAppearanceSettings: AppAppearanceSettings
) {
  const nextStudio = { ...uiThemeStudio, activeThemeId: themeId };
  const patch = appAppearanceSettings.followSystemTheme
    ? {
        uiThemeStudio: nextStudio,
        appAppearanceSettings: { ...appAppearanceSettings, followSystemTheme: false },
      }
    : { uiThemeStudio: nextStudio };
  emitAiSettingsUpdated(patch);
  void updateAppSettingsApi(patch).catch(() => {});
}
import {
  ALL_NAV_ITEMS,
  QUICK_CREATE_ACTIONS,
  normalizeSearchText,
} from "./nav-config";
import { THEME_OPTIONS } from "./ThemeMenu";

export interface RemoteDocItem {
  id: string;
  title: string;
  author?: string | null;
  fileType?: string | null;
  folder?: string | null;
}

export interface RemoteCourseItem {
  id: string;
  title: string;
  description?: string | null;
}

export interface RemoteNoteItem {
  id: string;
  title: string;
  documentId?: string | null;
}

export interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  badge?: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

type AppContextValue = ReturnType<typeof useApp>;

export function buildPaletteEntries(params: {
  docs: RemoteDocItem[];
  courses: RemoteCourseItem[];
  notes: RemoteNoteItem[];
  t: AppContextValue["t"];
  theme: AppContextValue["theme"];
  locale: AppContextValue["locale"];
  setTheme: AppContextValue["setTheme"];
  setLocale: AppContextValue["setLocale"];
  activeStudioThemeId?: string;
  customThemes?: UiThemeDefinition[];
  onSelectStudioTheme?: (themeId: string) => void;
  navigate: (href: string) => void;
  onClose: () => void;
}): PaletteEntry[] {
  const {
    docs,
    courses,
    notes,
    t,
    theme,
    locale,
    setTheme,
    setLocale,
    activeStudioThemeId,
    customThemes = [],
    onSelectStudioTheme,
    navigate,
    onClose,
  } = params;
  const list: PaletteEntry[] = [];

  for (const item of ALL_NAV_ITEMS) {
    const label = t(item.labelKey);
    const subtitle = item.descriptionKey ? t(item.descriptionKey) : undefined;
    list.push({
      id: `nav-${item.id}`,
      group: t("navCommandGroupPages"),
      label,
      subtitle,
      keywords: [label, subtitle ?? "", ...(item.keywords ?? [])].join(" "),
      icon: item.icon,
      onSelect: () => navigate(item.href),
    });
  }

  for (const action of QUICK_CREATE_ACTIONS) {
    const label = t(action.labelKey);
    const subtitle = t(action.descriptionKey);
    list.push({
      id: `action-${action.id}`,
      group: t("navCommandGroupActions"),
      label,
      subtitle,
      keywords: [label, subtitle, ...(action.keywords ?? [])].join(" "),
      icon: action.icon,
      onSelect: () => navigate(action.href),
    });
  }

  for (const doc of docs.slice(0, 30)) {
    const subtitle = [doc.author, doc.folder].filter(Boolean).join(" • ");
    list.push({
      id: `doc-${doc.id}`,
      group: t("navCommandGroupDocuments"),
      label: doc.title,
      subtitle: subtitle || undefined,
      badge: doc.fileType ? doc.fileType.toUpperCase() : undefined,
      keywords: [
        doc.title,
        doc.author ?? "",
        doc.folder ?? "",
        doc.fileType ?? "",
      ].join(" "),
      icon: BookOpen,
      onSelect: () => navigate(`/reader/${doc.id}`),
    });
  }

  for (const course of courses.slice(0, 20)) {
    list.push({
      id: `course-${course.id}`,
      group: t("navCommandGroupCourses"),
      label: course.title,
      subtitle: course.description || undefined,
      keywords: [course.title, course.description ?? ""].join(" "),
      icon: FolderKanban,
      onSelect: () => navigate(`/courses/${course.id}`),
    });
  }

  for (const note of notes.slice(0, 25)) {
    list.push({
      id: `note-${note.id}`,
      group: t("navCommandGroupNotes"),
      label: note.title || t("navNotes"),
      keywords: [note.title || ""].join(" "),
      icon: StickyNote,
      onSelect: () => navigate(`/notes?noteId=${encodeURIComponent(note.id)}`),
    });
  }

  for (const opt of THEME_OPTIONS) {
    const label = `${t("navThemeTitle")}: ${t(opt.labelKey)}`;
    list.push({
      id: `theme-${opt.id}`,
      group: t("navCommandGroupAppearance"),
      label,
      badge: (!activeStudioThemeId || activeStudioThemeId === "classic") && theme === opt.id ? "Active" : undefined,
      keywords: `${label} theme ${opt.id} dark light sepia sang toi`,
      icon: opt.icon,
      onSelect: () => {
        onSelectStudioTheme?.("classic");
        setTheme(opt.id);
        onClose();
      },
    });
  }

  if (onSelectStudioTheme) {
    const studioThemes = [...customThemes, ...CURATED_UI_THEMES];
    for (const item of studioThemes) {
      const displayName = locale === "vi" && item.nameVi ? item.nameVi : item.name;
      list.push({
        id: `studio-theme-${item.id}`,
        group: t("navCommandGroupAppearance"),
        label: `Theme Studio: ${displayName}`,
        subtitle: locale === "vi" ? item.descriptionVi ?? item.description : item.description,
        badge: activeStudioThemeId === item.id ? "Active" : item.builtin ? item.category : "Custom",
        keywords: `theme studio giao dien ${item.name} ${item.nameVi ?? ""} ${item.category} ${item.style.surfaceStyle} ${item.style.atmosphere}`,
        icon: item.builtin ? Palette : Sparkles,
        onSelect: () => {
          onSelectStudioTheme(item.id);
          onClose();
        },
      });
    }
  }

  list.push({
    id: "open-theme-studio",
    group: t("navCommandGroupAppearance"),
    label: locale === "vi" ? "Mở Studio Giao diện (UI Theme Studio)" : "Open UI Theme Studio",
    keywords: "theme studio customize palette glass aurora giao dien tuy chinh",
    icon: Sparkles,
    onSelect: () => navigate("/settings?tab=theme-studio"),
  });

  const langLabel = t("navSwitchLanguage");
  list.push({
    id: "toggle-locale",
    group: t("navCommandGroupAppearance"),
    label: langLabel,
    badge: locale === "vi" ? "EN" : "VI",
    keywords: `${langLabel} language ngon ngu english vietnamese vi en`,
    icon: Languages,
    onSelect: () => {
      setLocale(locale === "vi" ? "en" : "vi");
      onClose();
    },
  });

  return list.map((entry) => ({
    ...entry,
    keywords: normalizeSearchText(entry.keywords),
  }));
}

export function filterPaletteEntries(
  entries: PaletteEntry[],
  query: string,
  t: AppContextValue["t"]
): PaletteEntry[] {
  const q = normalizeSearchText(query);
  if (!q) {
    const countsByGroup = new Map<string, number>();
    return entries.filter((entry) => {
      const current = countsByGroup.get(entry.group) ?? 0;
      const limit =
        entry.group === t("navCommandGroupPages")
          ? 8
          : entry.group === t("navCommandGroupActions")
            ? 4
            : entry.group === t("navCommandGroupAppearance")
              ? 4
              : 4;
      if (current >= limit) return false;
      countsByGroup.set(entry.group, current + 1);
      return true;
    });
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    const haystack = entry.keywords;
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function groupPaletteEntries(filtered: PaletteEntry[]) {
  const grouped: Array<{
    group: string;
    items: Array<{ entry: PaletteEntry; index: number }>;
  }> = [];
  const groupIndexMap = new Map<string, number>();
  filtered.forEach((entry, index) => {
    let gIdx = groupIndexMap.get(entry.group);
    if (gIdx === undefined) {
      gIdx = grouped.length;
      groupIndexMap.set(entry.group, gIdx);
      grouped.push({ group: entry.group, items: [] });
    }
    grouped[gIdx].items.push({ entry, index });
  });
  return grouped;
}

export function CommandPaletteFooter({ t }: { t: AppContextValue["t"] }) {
  return (
    <div
      className="flex items-center justify-between border-t px-4 py-2 text-[11px]"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-secondary)",
        color: "var(--text-muted)",
      }}
    >
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1">
          <kbd
            className="rounded border px-1 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            ↑↓
          </kbd>
          {t("navCommandHintNavigate")}
        </span>
        <span className="flex items-center gap-1">
          <kbd
            className="rounded border px-1 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            ↵
          </kbd>
          {t("navCommandHintOpen")}
        </span>
      </div>
      <span className="flex items-center gap-1">
        <kbd
          className="rounded border px-1 py-0.5 font-mono text-[10px]"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          Esc
        </kbd>
        {t("navCommandHintClose")}
      </span>
    </div>
  );
}
