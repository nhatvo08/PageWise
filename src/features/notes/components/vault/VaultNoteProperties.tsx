"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteFolderItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { PropertyHeader } from "./PropertyHeader";
import { CustomProperties } from "./CustomProperties";
import { PropertyActions } from "./PropertyActions";
import {
  CategorySelectorRow,
  FolderDocumentFields,
} from "./VaultNotePropertiesParts";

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

function buildHierarchicalFolders(folders: NoteFolderItem[]) {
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
}

function validatePropertyKey(
  rawKey: string,
  locale: "vi" | "en"
): { key: string; error: string | null } {
  const k = rawKey.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (
    !SAFE_PROPERTY_KEY_RE.test(k) ||
    FORBIDDEN_PROPERTY_KEYS.has(k) ||
    FORBIDDEN_PROPERTY_KEYS.has(rawKey)
  ) {
    return {
      key: k,
      error:
        locale === "vi"
          ? "Tên thuộc tính không hợp lệ (chỉ gồm chữ, số, _, -, tối đa 60 ký tự và không dùng từ khóa hệ thống)."
          : "Invalid property key (letters, numbers, _, -, max 60 chars, no reserved keys).",
    };
  }
  return { key: k, error: null };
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

  const hierarchicalFolders = useMemo(
    () => buildHierarchicalFolders(folders),
    [folders]
  );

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
    const v = newPropVal.trim();
    if (!rawKey || !v) return;
    const { key, error } = validatePropertyKey(rawKey, locale);
    if (error) {
      setPropError(error);
      return;
    }
    setPropError(null);
    onChangeProperties({ ...properties, [key]: v.slice(0, 500) });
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
      <PropertyHeader {...{
        setOpen, open, t, currentFolder, documentId, unitIndex, linkedDoc, unitLabel,
        categoryMeta, locale, tags, hiddenTagCount, propEntries,
      }} />

      {open && (
        <div
          className="mt-2 max-h-[40vh] overflow-y-auto border-t pt-2.5 pb-1 space-y-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <FolderDocumentFields
            folderId={folderId}
            documentId={documentId}
            unitIndex={unitIndex}
            units={units}
            hierarchicalFolders={hierarchicalFolders}
            documents={documents}
            locale={locale}
            labels={{
              folder: t("vaultPropFolder"),
              rootFolder: t("vaultRootFolder"),
              document: t("vaultPropDocument"),
              standalone: t("vaultStandaloneLabel"),
              openInReader: t("openInReader"),
              wholeBook: t("noteScopeWholeBook"),
            }}
            onChangeFolderId={onChangeFolderId}
            onChangeDocumentId={onChangeDocumentId}
            onChangeUnit={onChangeUnit}
          />

          <CategorySelectorRow
            category={category}
            locale={locale}
            label={t("vaultPropCategory")}
            onChangeCategory={onChangeCategory}
          />

          <CustomProperties {...{
            t, tags, inlineTags, locale, onRemoveTag, onChangeTags, tagInput, setTagInput,
            addTag, aliases, onChangeAliases, aliasInput, setAliasInput, addAlias,
          }} />

          <PropertyActions {...{
            t, propEntries, properties, onChangeProperties, newPropKey, setNewPropKey,
            propError, setPropError, newPropVal, setNewPropVal, addProperty,
          }} />
        </div>
      )}
    </div>
  );
}
