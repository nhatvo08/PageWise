"use client";

import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import { createClaimApi } from "../api";
import type { ClaimStance, MemoryOverview } from "../schemas";

interface Props {
  linkTargets: MemoryOverview["linkTargets"];
  onCreated: () => Promise<void>;
  onCancel: () => void;
}

export function ClaimCreateForm({ linkTargets, onCreated, onCancel }: Props) {
  const { t } = useApp();
  const [statement, setStatement] = useState("");
  const [stance, setStance] = useState<ClaimStance>("tentative");
  const [confidence, setConfidence] = useState(0.65);
  const [domainTag, setDomainTag] = useState("");
  const [sourceExcerpt, setSourceExcerpt] = useState("");
  const [originDocumentId, setOriginDocumentId] = useState("");
  const [conceptId, setConceptId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (statement.trim().length < 3 || saving) return;
    setSaving(true);
    setError(null);
    try {
      await createClaimApi({
        statement: statement.trim(),
        stance,
        confidence,
        domainTag: domainTag.trim(),
        sourceExcerpt: sourceExcerpt.trim(),
        originDocumentId: originDocumentId || null,
        conceptId: conceptId || null,
        provenanceOrigin: "human",
        privacyMode: "standard",
      });
      await onCreated();
      onCancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save claim");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-xl border border-border bg-bg-secondary/60 p-4 text-xs"
    >
      <label className="block space-y-1">
        <span className="font-medium text-text-secondary">
          {t("memClaimStatementLabel")}
        </span>
        <textarea
          rows={3}
          required
          value={statement}
          onChange={(e) => setStatement(e.target.value)}
          placeholder={t("memClaimStatementPlaceholder")}
          className="w-full rounded-lg border border-border bg-bg-primary p-2.5 text-sm text-text-primary focus:border-accent focus:outline-none"
        />
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memStanceLabel")}
          </span>
          <select
            value={stance}
            onChange={(e) => setStance(e.target.value as ClaimStance)}
            className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary"
          >
            <option value="believe">{t("memStanceBelieve")}</option>
            <option value="tentative">{t("memStanceTentative")}</option>
            <option value="questioning">{t("memStanceQuestioning")}</option>
            <option value="rejected">{t("memStanceRejected")}</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memConfidenceLabel")}: {Math.round(confidence * 100)}%
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={confidence}
            onChange={(e) => setConfidence(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </label>

        <label className="space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memDomainTagLabel")}
          </span>
          <input
            type="text"
            value={domainTag}
            onChange={(e) => setDomainTag(e.target.value)}
            placeholder={t("memDomainTagPlaceholder")}
            className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memLinkDocLabel")}
          </span>
          <select
            value={originDocumentId}
            onChange={(e) => setOriginDocumentId(e.target.value)}
            className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary"
          >
            <option value="">{t("memNoneOption")}</option>
            {linkTargets.documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memLinkConceptLabel")}
          </span>
          <select
            value={conceptId}
            onChange={(e) => setConceptId(e.target.value)}
            className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary"
          >
            <option value="">{t("memNoneOption")}</option>
            {linkTargets.concepts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1">
        <span className="font-medium text-text-secondary">
          {t("memSourceExcerptLabel")}
        </span>
        <input
          type="text"
          value={sourceExcerpt}
          onChange={(e) => setSourceExcerpt(e.target.value)}
          className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs text-text-primary"
        />
      </label>

      {error && <p className="text-danger">{error}</p>}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          {t("memSaveClaimBtn")}
        </Button>
      </div>
    </form>
  );
}
