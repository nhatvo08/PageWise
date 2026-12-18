"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  Globe,
  MapPin,
  Tag,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteFolderItem } from "@/contracts";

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
      {/* Compact 1-line summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer hover:opacity-80 shrink-0"
          style={{ color: "var(--text-secondary)" }}
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          <span>{t("vaultProperties")}</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] min-w-0">
          {/* Quick section pill */}
          <span
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium max-w-[140px] truncate"
            style={{
              backgroundColor:
                unitIndex !== null ? "var(--accent-soft)" : "var(--bg-elevated)",
              color:
                unitIndex !== null ? "var(--accent)" : "var(--text-muted)",
            }}
            title={
              unitIndex !== null
                ? unitLabel || sectionFallback(unitIndex)
                : t("noteScopeWholeBook")
            }
          >
            {unitIndex !== null ? (
              <MapPin className="h-2.5 w-2.5 shrink-0" />
            ) : (
              <Globe className="h-2.5 w-2.5 shrink-0" />
            )}
            <span className="truncate">
              {unitIndex !== null
                ? unitLabel || sectionFallback(unitIndex)
                : t("noteScopeWholeBook")}
            </span>
          </span>

          {/* Category pill */}
          <span
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium"
            style={{
              backgroundColor: `color-mix(in srgb, ${catMeta.color} 15%, transparent)`,
              color: catMeta.color,
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: catMeta.color }}
            />
            <span>{catMeta.label[locale]}</span>
          </span>

          {activeFolderLabel && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 max-w-[110px] truncate"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-secondary)",
              }}
              title={activeFolderLabel}
            >
              <Folder className="h-2.5 w-2.5 shrink-0 opacity-70" />
              <span className="truncate">{activeFolderLabel}</span>
            </span>
          )}

          {tags.slice(0, 2).map((tg) => (
            <span
              key={tg}
              className="rounded-full px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                color: "var(--text-muted)",
              }}
            >
              {inlineTagSet.has(tg.toLowerCase()) ? `#${tg}` : tg}
            </span>
          ))}
          {tags.length > 2 && (
            <span
              className="text-[10px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              +{tags.length - 2}
            </span>
          )}
        </div>
      </div>

      {/* Expanded properties editor */}
      {open && (
        <div className="mt-2.5 space-y-2 pb-1">
          <div className="flex flex-wrap items-center gap-2">
            {/* Section Picker */}
            {units.length > 0 ? (
              <UnitPicker
                units={units}
                value={unitIndex}
                currentUnit={currentUnit}
                allowWholeDocument
                wholeDocumentLabel={t("noteScopeWholeBook")}
                compact
                onChange={(nextUnit) => {
                  if (nextUnit === null) {
                    onChangeUnit(null, "");
                  } else {
                    const found = units.find((u) => u.unitIndex === nextUnit);
                    onChangeUnit(
                      nextUnit,
                      found?.displayLabel || sectionFallback(nextUnit)
                    );
                  }
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (unitIndex !== null) {
                    onChangeUnit(null, "");
                  } else {
                    onChangeUnit(currentUnit, currentUnitLabel);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor:
                    unitIndex !== null
                      ? "var(--accent-soft)"
                      : "var(--bg-elevated)",
                  borderColor:
                    unitIndex !== null
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    unitIndex !== null
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {unitIndex !== null ? (
                  <>
                    <MapPin className="h-3 w-3" />
                    <span>{unitLabel || sectionFallback(unitIndex)}</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-3 w-3" />
                    <span>{t("noteScopeWholeBook")}</span>
                  </>
                )}
              </button>
            )}

            {/* Folder Selector */}
            <label className="inline-flex items-center gap-1.5 text-[11px] min-w-[130px] flex-1">
              <Folder className="h-3.5 w-3.5 shrink-0 opacity-70" />
              <select
                value={folderId || ""}
                onChange={(e) => onChangeFolderId(e.target.value || null)}
                aria-label={t("vaultPropFolder")}
                className="w-full rounded-lg border px-2 py-1 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{t("vaultRootFolder")}</option>
                {folderOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Category */}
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

          {/* Tags */}
          <div className="flex flex-wrap items-center gap-1">
            <Tag className="h-3 w-3 opacity-60 shrink-0" />
            {tags.map((tg) => {
              const isInline = inlineTagSet.has(tg.toLowerCase());
              return (
                <span
                  key={tg}
                  title={
                    isInline
                      ? locale === "vi"
                        ? "Tag trong nội dung (#tag) — bấm X để gỡ khỏi bài (Ctrl+Z để hoàn tác)"
                        : "Inline #tag in note body — click X to remove from content (Ctrl+Z to undo)"
                      : locale === "vi"
                        ? "Tag thuộc tính"
                        : "Property tag"
                  }
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: isInline
                      ? "var(--accent-soft)"
                      : "var(--bg-elevated)",
                    color: isInline ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span>{isInline ? `#${tg}` : tg}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveTag(tg)}
                    aria-label={`Remove ${isInline ? "#" : ""}${tg}`}
                    className="cursor-pointer opacity-70 hover:opacity-100"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              );
            })}
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  submitTag(tagInput);
                } else if (
                  e.key === "Backspace" &&
                  !tagInput &&
                  tags.length > 0
                ) {
                  onRemoveTag(tags[tags.length - 1]);
                }
              }}
              onBlur={() => {
                if (tagInput.trim()) submitTag(tagInput);
              }}
              placeholder={t("addTagPlaceholder")}
              className="min-w-[100px] flex-1 bg-transparent text-[11px] outline-none"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>

          {/* Aliases */}
          <div className="flex flex-wrap items-center gap-1">
            <span
              className="text-[10px] font-semibold uppercase"
              style={{ color: "var(--text-muted)" }}
            >
              {t("vaultPropAliases")}:
            </span>
            {aliases.map((al) => (
              <span
                key={al}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-secondary)",
                }}
              >
                {al}
                <button
                  type="button"
                  onClick={() =>
                    onChangeAliases(aliases.filter((x) => x !== al))
                  }
                  aria-label={`Remove alias ${al}`}
                  className="cursor-pointer opacity-70 hover:opacity-100"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={aliasInput}
              onChange={(e) => setAliasInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  submitAlias(aliasInput);
                }
              }}
              onBlur={() => {
                if (aliasInput.trim()) submitAlias(aliasInput);
              }}
              placeholder={t("vaultAliasesPlaceholder")}
              className="min-w-[110px] flex-1 bg-transparent text-[11px] outline-none"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
