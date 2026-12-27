"use client";

import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import { createManualConceptApi } from "../api";

interface ConceptCreateCardProps {
  documents: Array<{ id: string; title: string; totalUnits: number }>;
  defaultDocumentId?: string;
  onCreated: () => Promise<void>;
  onCancel: () => void;
}

export function ConceptCreateCard({
  documents,
  defaultDocumentId,
  onCreated,
  onCancel,
}: ConceptCreateCardProps) {
  const { t } = useApp();
  const [documentId, setDocumentId] = useState(
    defaultDocumentId || documents[0]?.id || ""
  );
  const [title, setTitle] = useState("");
  const [shortDefinition, setShortDefinition] = useState("");
  const [unitIndex, setUnitIndex] = useState("1");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentId || !title.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      await createManualConceptApi({
        documentId,
        title: title.trim(),
        shortDefinition: shortDefinition.trim(),
        unitIndex: Math.max(1, Math.trunc(Number(unitIndex)) || 1),
      });
      await onCreated();
      onCancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create concept");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-border-subtle bg-bg-elevated p-4 space-y-3"
    >
      <div className="text-sm font-semibold text-text-primary">
        {t("masteryCreateTitle")}
      </div>
      {error && (
        <div className="rounded-lg bg-danger-soft px-3 py-1.5 text-xs text-danger">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <select
          value={documentId}
          onChange={(e) => setDocumentId(e.target.value)}
          className="rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none"
        >
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("masteryConceptTitlePlaceholder")}
          className="sm:col-span-2 rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none focus:border-accent"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <input
          value={shortDefinition}
          onChange={(e) => setShortDefinition(e.target.value)}
          placeholder={t("masteryConceptDefPlaceholder")}
          className="sm:col-span-3 rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none focus:border-accent"
        />
        <input
          type="number"
          min={1}
          value={unitIndex}
          onChange={(e) => setUnitIndex(e.target.value)}
          aria-label={t("masteryUnitLabel")}
          placeholder={t("masteryUnitLabel")}
          className="rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs outline-none focus:border-accent"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
