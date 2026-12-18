"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  BookOpen,
  Folder,
  Tag,
  X,
  Plus,
  ExternalLink,
  SlidersHorizontal,
  MapPin,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteFolderItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";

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
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 rounded-md py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-80 shrink-0"
          style={{ color: "var(--text-secondary)" }}
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{t("vaultProperties")}</span>
        </button>

        {/* Compact summary pills when collapsed (hidden when expanded to avoid duplicate clutter) */}
        {!open && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] min-w-0">
            {currentFolder && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] max-w-[140px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-secondary)",
                }}
              >
                <Folder className="h-2.5 w-2.5 shrink-0 opacity-70" />
                <span className="truncate">{currentFolder.name}</span>
              </span>
            )}
            {documentId && (
              <Link
                href={`/reader/${documentId}${unitIndex !== null ? `?unit=${unitIndex}` : ""}`}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium hover:underline max-w-[200px]"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <BookOpen className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {linkedDoc?.title || t("editorDetailDoc")}
                  {unitLabel ? ` · ${unitLabel}` : ""}
                </span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              </Link>
            )}
            {categoryMeta && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: `color-mix(in srgb, ${categoryMeta.color} 15%, transparent)`,
                  color: categoryMeta.color,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: categoryMeta.color }}
                />
                <span>{categoryMeta.label[locale]}</span>
              </span>
            )}
            {tags.slice(0, 4).map((tg) => (
              <span
                key={tg}
                className="rounded-full px-1.5 py-0.5 text-[10px] max-w-[120px] truncate"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-secondary)",
                }}
              >
                #{tg}
              </span>
            ))}
            {hiddenTagCount > 0 && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-muted)",
                }}
              >
                +{hiddenTagCount}
              </span>
            )}
            {propEntries.length > 0 && (
              <span
                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  color: "var(--text-muted)",
                }}
              >
                <SlidersHorizontal className="h-2.5 w-2.5" />
                <span>{propEntries.length}</span>
              </span>
            )}
          </div>
        )}
      </div>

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
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Tags */}
            <div className="min-w-0 space-y-1">
              <div
                className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                <Tag className="h-3 w-3 shrink-0" />
                <span>{t("vaultPropTags")}</span>
              </div>
              <div
                className="flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 min-h-[32px]"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {tags.map((tg) => {
                  const isInline = Boolean(inlineTags?.has(tg.toLowerCase()));
                  return (
                    <span
                      key={tg}
                      title={
                        isInline
                          ? locale === "vi"
                            ? "Tag viết trong nội dung (#tag) — bấm X để gỡ khỏi bài (Ctrl+Z để hoàn tác)"
                            : "Inline #tag in note body — click X to remove from content (Ctrl+Z to undo)"
                          : locale === "vi"
                            ? "Tag thuộc tính"
                            : "Property tag"
                      }
                      className="inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                      style={{
                        backgroundColor: isInline
                          ? "var(--accent-soft)"
                          : "var(--bg-elevated)",
                        color: isInline
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <span className="truncate">{isInline ? `#${tg}` : tg}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (onRemoveTag) {
                            onRemoveTag(tg, isInline);
                          } else {
                            onChangeTags(tags.filter((x) => x !== tg));
                          }
                        }}
                        aria-label={`Remove ${isInline ? "#" : ""}${tg}`}
                        className="shrink-0 cursor-pointer opacity-70 hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  );
                })}
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  }}
                  onBlur={() => tagInput.trim() && addTag(tagInput)}
                  placeholder={t("addTagPlaceholder")}
                  className="min-w-[84px] flex-1 bg-transparent text-[11px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>
            </div>

            {/* Aliases */}
            <div className="min-w-0 space-y-1">
              <div
                className="text-[10px] font-semibold uppercase tracking-wide"
                style={{ color: "var(--text-muted)" }}
              >
                {t("vaultPropAliases")}
              </div>
              <div
                className="flex flex-wrap items-center gap-1 rounded-lg border px-2 py-1 min-h-[32px]"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {aliases.map((al) => (
                  <span
                    key={al}
                    className="inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span className="truncate">{al}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAliases(aliases.filter((x) => x !== al))
                      }
                      aria-label={`Remove alias ${al}`}
                      className="shrink-0 cursor-pointer opacity-70 hover:opacity-100"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addAlias(aliasInput);
                    }
                  }}
                  onBlur={() => aliasInput.trim() && addAlias(aliasInput)}
                  placeholder={t("vaultAliasesPlaceholder")}
                  className="min-w-[96px] flex-1 bg-transparent text-[11px] outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>
            </div>
          </div>

          {/* Row 5: Custom YAML Properties */}
          <div className="space-y-1.5">
            <div
              className="text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              {t("vaultPropCustom")}
            </div>

            {propEntries.length > 0 && (
              <div className="space-y-1">
                {propEntries.map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center gap-2 rounded-lg border px-2 py-1 text-[11px] min-w-0"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span
                      className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] max-w-[140px] truncate"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-muted)",
                      }}
                      title={k}
                    >
                      {k}
                    </span>
                    <span className="min-w-0 flex-1 truncate" title={v}>
                      {v}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...properties };
                        delete next[k];
                        onChangeProperties(next);
                      }}
                      aria-label={`Remove property ${k}`}
                      className="shrink-0 cursor-pointer opacity-60 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                value={newPropKey}
                onChange={(e) => {
                  setNewPropKey(e.target.value);
                  if (propError) setPropError(null);
                }}
                placeholder={t("vaultPropKeyPlaceholder")}
                className="w-28 min-w-0 shrink-0 rounded-lg border px-2 py-1 text-[11px] font-mono outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: propError
                    ? "var(--danger)"
                    : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <input
                value={newPropVal}
                onChange={(e) => setNewPropVal(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addProperty()}
                placeholder={t("vaultPropValuePlaceholder")}
                className="min-w-[110px] flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={addProperty}
                disabled={!newPropKey.trim() || !newPropVal.trim()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 disabled:opacity-45"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Plus className="h-3 w-3" />
                <span>{t("vaultAddProperty")}</span>
              </button>
            </div>
            {propError && (
              <p className="text-[10px]" style={{ color: "var(--danger)" }}>
                {propError}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
