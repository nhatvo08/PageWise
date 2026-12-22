"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Folder, ExternalLink, MapPin } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteFolderItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { PropertyHeader } from "./PropertyHeader";
import { CustomProperties } from "./CustomProperties";
import { PropertyActions } from "./PropertyActions";

const SAFE_PROPERTY_KEY_RE = /^[A-Za-z0-9_-]{1,60}$/;
const FORBIDDEN_PROPERTY_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

interface VaultNotePropertiesProps {
  documentId: string | null;
  folderId: string | null;
  category: NoteCategory;
  tags: string[];
  inlineTags?: Set<string>;
  aliases: string[];
  properties: Record<string, string>;
  unitIndex: number | null;
  unitLabel: string;
  units?: UnitOption[];
  folders: NoteFolderItem[];
  documents: VaultDocSummary[];
  onChangeDocumentId: (docId: string | null) => void;
  onChangeUnit?: (unitIndex: number | null, unitLabel: string) => void;
  onChangeFolderId: (folderId: string | null) => void;
  onChangeCategory: (cat: NoteCategory) => void;
  onChangeTags: (tags: string[]) => void;
  onRemoveTag?: (tag: string, isInline: boolean) => void;
  onChangeAliases: (aliases: string[]) => void;
  onChangeProperties: (props: Record<string, string>) => void;
}

export function VaultNoteProperties({
  documentId,
  folderId,
  category,
  tags,
  inlineTags,
  aliases,
  properties,
  unitIndex,
  unitLabel,
  units = [],
  folders,
  documents,
  onChangeDocumentId,
  onChangeUnit,
  onChangeFolderId,
  onChangeCategory,
  onChangeTags,
  onRemoveTag,
  onChangeAliases,
  onChangeProperties,
}: VaultNotePropertiesProps) {
  const { t, locale } = useApp();
  const [open, setOpen] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [aliasInput, setAliasInput] = useState("");
  const [newPropKey, setNewPropKey] = useState("");
  const [newPropVal, setNewPropVal] = useState("");
  const [propError, setPropError] = useState<string | null>(null);

  const hierarchicalFolders = useMemo(() => {
    const byId = new Map(folders.map((f) => [f.id, f]));
    const cache = new Map<string, string>();
    const resolve = (id: string, stack = new Set<string>()): string => {
      const hit = cache.get(id);
      if (hit !== undefined) return hit;
      if (stack.has(id)) return "";
      stack.add(id);
      const f = byId.get(id);
      if (!f) return "";
      const parent = f.parentId ? resolve(f.parentId, stack) : "";
      const full = parent ? `${parent} / ${f.name}` : f.name;
      cache.set(id, full);
      return full;
    };
    return folders
      .map((f) => ({ id: f.id, label: resolve(f.id) || f.name }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [folders]);

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) return;
    if (!tags.some((tg) => tg.toLowerCase() === clean.toLowerCase())) {
      onChangeTags([...tags, clean]);
    }
    setTagInput("");
  };

  const addAlias = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!aliases.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      onChangeAliases([...aliases, clean]);
    }
    setAliasInput("");
  };

  const addProperty = () => {
    const rawKey = newPropKey.trim();
    const k = rawKey.replace(/[^a-zA-Z0-9_-]/g, "_");
    const v = newPropVal.trim();
    if (!rawKey || !v) return;
    if (
      !SAFE_PROPERTY_KEY_RE.test(k) ||
      FORBIDDEN_PROPERTY_KEYS.has(k) ||
      FORBIDDEN_PROPERTY_KEYS.has(rawKey)
    ) {
      setPropError(
        locale === "vi"
          ? "Tên thuộc tính không hợp lệ (chỉ gồm chữ, số, _, -, tối đa 60 ký tự và không dùng từ khóa hệ thống)."
          : "Invalid property key (letters, numbers, _, -, max 60 chars, no reserved keys)."
      );
      return;
    }
    setPropError(null);
    onChangeProperties({ ...properties, [k]: v.slice(0, 500) });
    setNewPropKey("");
    setNewPropVal("");
  };

  const propEntries = Object.entries(properties);
  const linkedDoc = documentId
    ? documents.find((d) => d.id === documentId) ?? null
    : null;
  const currentFolder = folderId
    ? folders.find((f) => f.id === folderId) ?? null
    : null;
  const categoryMeta = NOTE_CATEGORY_META[category];
  const hiddenTagCount = Math.max(0, tags.length - 4);

  return (
    <div
      className="border-b px-4 py-1.5 text-xs shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Toggle Header Row */}
      <PropertyHeader {...{
        setOpen, open, t, currentFolder, documentId, unitIndex, linkedDoc, unitLabel,
        categoryMeta, locale, tags, hiddenTagCount, propEntries,
      }} />

      {/* Expanded Structured Properties Panel */}
      {open && (
        <div
          className="mt-2 max-h-[40vh] overflow-y-auto border-t pt-2.5 pb-1 space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {/* Row 1: Folder & Linked Document (strictly min-w-0 so long titles never blow up grid) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <label
                className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                <Folder className="h-3 w-3 shrink-0" />
                <span className="truncate">{t("vaultPropFolder")}</span>
              </label>
              <select
                value={folderId || ""}
                onChange={(e) => onChangeFolderId(e.target.value || null)}
                className="w-full min-w-0 truncate rounded-lg border px-2 py-1.5 text-xs outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{t("vaultRootFolder")}</option>
                {hierarchicalFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0 space-y-1">
              <label
                className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                <BookOpen className="h-3 w-3 shrink-0" />
                <span className="truncate">{t("vaultPropDocument")}</span>
              </label>
              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  value={documentId || ""}
                  onChange={(e) => onChangeDocumentId(e.target.value || null)}
                  className="flex-1 min-w-0 truncate rounded-lg border px-2 py-1.5 text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">{t("vaultStandaloneLabel")}</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
                {documentId && (
                  <Link
                    href={`/reader/${documentId}${unitIndex !== null ? `?unit=${unitIndex}` : ""}`}
                    className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg border hover:opacity-85"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                      color: "var(--accent)",
                    }}
                    title={t("openInReader")}
                    aria-label={t("openInReader")}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Optional Section/Unit Picker when linked to a document */}
          {documentId && units.length > 0 && onChangeUnit && (
            <div className="space-y-1">
              <div
                className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                <MapPin className="h-3 w-3 shrink-0" />
                <span>{locale === "vi" ? "Mục tài liệu" : "Section"}</span>
              </div>
              <UnitPicker
                units={units}
                value={unitIndex}
                allowWholeDocument
                wholeDocumentLabel={t("noteScopeWholeBook")}
                compact
                onChange={(nextUnit) => {
                  if (nextUnit === null) {
                    onChangeUnit(null, "");
                  } else {
                    const found = units.find((u) => u.unitIndex === nextUnit);
                    const fallback =
                      locale === "vi"
                        ? `Mục ${nextUnit}`
                        : `Section ${nextUnit}`;
                    onChangeUnit(nextUnit, found?.displayLabel || fallback);
                  }
                }}
              />
            </div>
          )}

          {/* Row 2: Category */}
          <div className="space-y-1">
            <div
              className="text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              {t("vaultPropCategory")}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => {
                const meta = NOTE_CATEGORY_META[cat];
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onChangeCategory(cat)}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active
                        ? `color-mix(in srgb, ${meta.color} 16%, transparent)`
                        : "var(--bg-primary)",
                      borderColor: active ? meta.color : "var(--border-subtle)",
                      color: active ? meta.color : "var(--text-secondary)",
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.label[locale]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3 & 4: Tags & Aliases */}
          <CustomProperties {...{
            t, tags, inlineTags, locale, onRemoveTag, onChangeTags, tagInput, setTagInput,
            addTag, aliases, onChangeAliases, aliasInput, setAliasInput, addAlias,
          }} />

          {/* Row 5: Custom YAML Properties */}
          <PropertyActions {...{
            t, propEntries, properties, onChangeProperties, newPropKey, setNewPropKey,
            propError, setPropError, newPropVal, setNewPropVal, addProperty,
          }} />
        </div>
      )}
    </div>
  );
}
