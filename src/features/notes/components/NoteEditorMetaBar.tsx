"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteFolderItem } from "@/contracts";
import {
  MetaBarAliasesEditor,
  MetaBarScopeAndFolder,
  MetaBarSummaryRow,
  MetaBarTagsEditor,
} from "./NoteEditorMetaBarParts";

interface NoteEditorMetaBarProps {
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  unitIndex: number | null;
  unitLabel: string;
  folderId: string | null;
  folders: NoteFolderItem[];
  category: NoteCategory;
  tags: string[];
  inlineTagSet: Set<string>;
  aliases: string[];
  onChangeUnit: (nextUnit: number | null, nextLabel: string) => void;
  onChangeFolderId: (nextFolderId: string | null) => void;
  onChangeCategory: (nextCat: NoteCategory) => void;
  onAddTag: (raw: string) => void;
  onRemoveTag: (tag: string) => void;
  onChangeAliases: (nextAliases: string[]) => void;
}

function buildFolderOptions(
  folders: NoteFolderItem[]
): Array<{ id: string; label: string }> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const pathCache = new Map<string, string>();
  const getPath = (id: string, stack = new Set<string>()): string => {
    const cached = pathCache.get(id);
    if (cached !== undefined) return cached;
    if (stack.has(id)) return "";
    stack.add(id);
    const f = byId.get(id);
    if (!f) return "";
    const parent = f.parentId ? getPath(f.parentId, stack) : "";
    const full = parent ? `${parent} / ${f.name}` : f.name;
    pathCache.set(id, full);
    return full;
  };
  return folders
    .map((f) => ({ id: f.id, label: getPath(f.id) || f.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function NoteEditorMetaBar({
  units,
  currentUnit,
  currentUnitLabel,
  unitIndex,
  unitLabel,
  folderId,
  folders,
  category,
  tags,
  inlineTagSet,
  aliases,
  onChangeUnit,
  onChangeFolderId,
  onChangeCategory,
  onAddTag,
  onRemoveTag,
  onChangeAliases,
}: NoteEditorMetaBarProps) {
  const { t, locale } = useApp();
  const [open, setOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [aliasInput, setAliasInput] = useState("");

  const folderOptions = useMemo(() => buildFolderOptions(folders), [folders]);
  const activeFolderLabel = useMemo(
    () => folderOptions.find((f) => f.id === folderId)?.label ?? "",
    [folderOptions, folderId]
  );

  const catMeta = NOTE_CATEGORY_META[category] || NOTE_CATEGORY_META.general;
  const sectionFallback = (idx: number) =>
    locale === "vi" ? `Mục ${idx}` : `Section ${idx}`;

  const submitTag = (raw: string) => {
    if (raw.trim()) onAddTag(raw);
    setTagInput("");
  };

  const submitAlias = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!aliases.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      onChangeAliases([...aliases, clean]);
    }
    setAliasInput("");
  };

  return (
    <div
      className="border-b px-3.5 py-1.5 text-xs shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <MetaBarSummaryRow
        open={open}
        onToggleOpen={() => setOpen((v) => !v)}
        unitIndex={unitIndex}
        unitLabel={unitLabel}
        sectionFallback={sectionFallback}
        catMeta={catMeta}
        activeFolderLabel={activeFolderLabel}
        tags={tags}
        inlineTagSet={inlineTagSet}
        locale={locale}
        t={t}
      />

      {open && (
        <div className="mt-2.5 space-y-2 pb-1">
          <MetaBarScopeAndFolder
            units={units}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            unitIndex={unitIndex}
            unitLabel={unitLabel}
            folderId={folderId}
            folderOptions={folderOptions}
            sectionFallback={sectionFallback}
            t={t}
            onChangeUnit={onChangeUnit}
            onChangeFolderId={onChangeFolderId}
          />

          <div className="flex flex-wrap items-center gap-1">
            {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => {
              const meta = NOTE_CATEGORY_META[cat];
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onChangeCategory(cat)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? `color-mix(in srgb, ${meta.color} 18%, transparent)`
                      : "var(--bg-primary)",
                    color: active ? meta.color : "var(--text-secondary)",
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span>{meta.label[locale]}</span>
                </button>
              );
            })}
          </div>

          <MetaBarTagsEditor
            tags={tags}
            inlineTagSet={inlineTagSet}
            tagInput={tagInput}
            locale={locale}
            placeholder={t("addTagPlaceholder")}
            onTagInputChange={setTagInput}
            onSubmitTag={submitTag}
            onRemoveTag={onRemoveTag}
          />

          <MetaBarAliasesEditor
            aliases={aliases}
            aliasInput={aliasInput}
            label={t("vaultPropAliases")}
            placeholder={t("vaultAliasesPlaceholder")}
            onAliasInputChange={setAliasInput}
            onSubmitAlias={submitAlias}
            onChangeAliases={onChangeAliases}
          />
        </div>
      )}
    </div>
  );
}
