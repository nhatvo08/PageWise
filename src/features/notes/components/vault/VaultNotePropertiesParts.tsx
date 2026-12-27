"use client";

import Link from "next/link";
import { BookOpen, Folder, ExternalLink, MapPin } from "lucide-react";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type { NoteCategory } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";

export function FolderDocumentFields({
  folderId,
  documentId,
  unitIndex,
  units,
  hierarchicalFolders,
  documents,
  locale,
  labels,
  onChangeFolderId,
  onChangeDocumentId,
  onChangeUnit,
}: {
  folderId: string | null;
  documentId: string | null;
  unitIndex: number | null;
  units: UnitOption[];
  hierarchicalFolders: Array<{ id: string; label: string }>;
  documents: VaultDocSummary[];
  locale: "vi" | "en";
  labels: {
    folder: string;
    rootFolder: string;
    document: string;
    standalone: string;
    openInReader: string;
    wholeBook: string;
  };
  onChangeFolderId: (folderId: string | null) => void;
  onChangeDocumentId: (docId: string | null) => void;
  onChangeUnit?: (unitIndex: number | null, unitLabel: string) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <label
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            <Folder className="h-3 w-3 shrink-0" />
            <span className="truncate">{labels.folder}</span>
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
            <option value="">{labels.rootFolder}</option>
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
            <span className="truncate">{labels.document}</span>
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
              <option value="">{labels.standalone}</option>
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
                title={labels.openInReader}
                aria-label={labels.openInReader}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>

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
            wholeDocumentLabel={labels.wholeBook}
            compact
            onChange={(nextUnit) => {
              if (nextUnit === null) {
                onChangeUnit(null, "");
              } else {
                const found = units.find((u) => u.unitIndex === nextUnit);
                const fallback =
                  locale === "vi" ? `Mục ${nextUnit}` : `Section ${nextUnit}`;
                onChangeUnit(nextUnit, found?.displayLabel || fallback);
              }
            }}
          />
        </div>
      )}
    </>
  );
}

export function CategorySelectorRow({
  category,
  locale,
  label,
  onChangeCategory,
}: {
  category: NoteCategory;
  locale: "vi" | "en";
  label: string;
  onChangeCategory: (cat: NoteCategory) => void;
}) {
  return (
    <div className="space-y-1">
      <div
        className="text-[10px] font-semibold uppercase tracking-wide"
        style={{ color: "var(--text-muted)" }}
      >
        {label}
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
  );
}
