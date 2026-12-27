"use client";

import {
  ChevronDown,
  ChevronRight,
  Folder,
  Globe,
  MapPin,
  Tag,
  X,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import type { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { Locale } from "@/lib/i18n/translations";

type Translator = ReturnType<typeof useApp>["t"];
type CategoryMeta = (typeof NOTE_CATEGORY_META)[keyof typeof NOTE_CATEGORY_META];

export function MetaBarSummaryRow({
  open,
  onToggleOpen,
  unitIndex,
  unitLabel,
  sectionFallback,
  catMeta,
  activeFolderLabel,
  tags,
  inlineTagSet,
  locale,
  t,
}: {
  open: boolean;
  onToggleOpen: () => void;
  unitIndex: number | null;
  unitLabel: string;
  sectionFallback: (idx: number) => string;
  catMeta: CategoryMeta;
  activeFolderLabel: string;
  tags: string[];
  inlineTagSet: Set<string>;
  locale: Locale;
  t: Translator;
}) {
  const scopeText =
    unitIndex !== null
      ? unitLabel || sectionFallback(unitIndex)
      : t("noteScopeWholeBook");

  return (
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <button
        type="button"
        onClick={onToggleOpen}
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
        <span
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium max-w-[140px] truncate"
          style={{
            backgroundColor:
              unitIndex !== null ? "var(--accent-soft)" : "var(--bg-elevated)",
            color:
              unitIndex !== null ? "var(--accent)" : "var(--text-muted)",
          }}
          title={scopeText}
        >
          {unitIndex !== null ? (
            <MapPin className="h-2.5 w-2.5 shrink-0" />
          ) : (
            <Globe className="h-2.5 w-2.5 shrink-0" />
          )}
          <span className="truncate">{scopeText}</span>
        </span>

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
  );
}

export function MetaBarScopeAndFolder({
  units,
  currentUnit,
  currentUnitLabel,
  unitIndex,
  unitLabel,
  folderId,
  folderOptions,
  sectionFallback,
  t,
  onChangeUnit,
  onChangeFolderId,
}: {
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  unitIndex: number | null;
  unitLabel: string;
  folderId: string | null;
  folderOptions: Array<{ id: string; label: string }>;
  sectionFallback: (idx: number) => string;
  t: Translator;
  onChangeUnit: (nextUnit: number | null, nextLabel: string) => void;
  onChangeFolderId: (nextFolderId: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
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
              unitIndex !== null ? "var(--accent-soft)" : "var(--bg-elevated)",
            borderColor:
              unitIndex !== null ? "var(--accent)" : "var(--border-subtle)",
            color:
              unitIndex !== null ? "var(--accent)" : "var(--text-secondary)",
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
  );
}

export function MetaBarTagsEditor({
  tags,
  inlineTagSet,
  tagInput,
  locale,
  placeholder,
  onTagInputChange,
  onSubmitTag,
  onRemoveTag,
}: {
  tags: string[];
  inlineTagSet: Set<string>;
  tagInput: string;
  locale: Locale;
  placeholder: string;
  onTagInputChange: (val: string) => void;
  onSubmitTag: (raw: string) => void;
  onRemoveTag: (tag: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Tag className="h-3 w-3 opacity-60 shrink-0" />
      {tags.map((tg) => {
        const isInline = inlineTagSet.has(tg.toLowerCase());
        const title = isInline
          ? locale === "vi"
            ? "Tag trong nội dung (#tag) — bấm X để gỡ khỏi bài (Ctrl+Z để hoàn tác)"
            : "Inline #tag in note body — click X to remove from content (Ctrl+Z to undo)"
          : locale === "vi"
            ? "Tag thuộc tính"
            : "Property tag";
        return (
          <span
            key={tg}
            title={title}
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
        onChange={(e) => onTagInputChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            onSubmitTag(tagInput);
          } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
            onRemoveTag(tags[tags.length - 1]);
          }
        }}
        onBlur={() => {
          if (tagInput.trim()) onSubmitTag(tagInput);
        }}
        placeholder={placeholder}
        className="min-w-[100px] flex-1 bg-transparent text-[11px] outline-none"
        style={{ color: "var(--text-secondary)" }}
      />
    </div>
  );
}

export function MetaBarAliasesEditor({
  aliases,
  aliasInput,
  label,
  placeholder,
  onAliasInputChange,
  onSubmitAlias,
  onChangeAliases,
}: {
  aliases: string[];
  aliasInput: string;
  label: string;
  placeholder: string;
  onAliasInputChange: (val: string) => void;
  onSubmitAlias: (raw: string) => void;
  onChangeAliases: (nextAliases: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span
        className="text-[10px] font-semibold uppercase"
        style={{ color: "var(--text-muted)" }}
      >
        {label}:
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
            onClick={() => onChangeAliases(aliases.filter((x) => x !== al))}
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
        onChange={(e) => onAliasInputChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            onSubmitAlias(aliasInput);
          }
        }}
        onBlur={() => {
          if (aliasInput.trim()) onSubmitAlias(aliasInput);
        }}
        placeholder={placeholder}
        className="min-w-[110px] flex-1 bg-transparent text-[11px] outline-none"
        style={{ color: "var(--text-secondary)" }}
      />
    </div>
  );
}
