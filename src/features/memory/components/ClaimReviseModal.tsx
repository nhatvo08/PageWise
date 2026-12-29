"use client";

import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import { reviseClaimApi } from "../api";
import type { ClaimChangeType, ClaimItem, ClaimStance } from "../schemas";

interface Props {
  claim: ClaimItem;
  onClose: () => void;
  onRevised: () => Promise<void>;
}

export function ClaimReviseModal({ claim, onClose, onRevised }: Props) {
  const { t } = useApp();
  const [statement, setStatement] = useState(claim.statement);
  const [stance, setStance] = useState<ClaimStance>(claim.stance);
  const [confidence, setConfidence] = useState(claim.confidence);
  const [changeType, setChangeType] = useState<ClaimChangeType>("refinement");
  const [changeReason, setChangeReason] = useState("");
  const [triggerEvidenceRef, setTriggerEvidenceRef] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!changeReason.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      await reviseClaimApi(claim.id, {
        statement: statement.trim(),
        stance,
        confidence,
        changeType,
        changeReason: changeReason.trim(),
        triggerEvidenceRef: triggerEvidenceRef.trim(),
      });
      await onRevised();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revise claim");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("memReviseTitle")}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg space-y-3 rounded-xl border border-border bg-bg-primary p-5 text-xs shadow-xl"
      >
        <h3 className="text-base font-semibold text-text-primary">
          {t("memReviseTitle")}
        </h3>

        <label className="block space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memClaimStatementLabel")}
          </span>
          <textarea
            rows={3}
            required
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            className="w-full rounded-lg border border-border bg-bg-secondary p-2.5 text-sm text-text-primary"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="font-medium text-text-secondary">
              {t("memChangeTypeLabel")}
            </span>
            <select
              value={changeType}
              onChange={(e) => setChangeType(e.target.value as ClaimChangeType)}
              className="w-full rounded-lg border border-border bg-bg-secondary px-2 py-2 text-xs text-text-primary"
            >
              <option value="refinement">{t("memChangeRefinement")}</option>
              <option value="correction">{t("memChangeCorrection")}</option>
              <option value="reversal">{t("memChangeReversal")}</option>
              <option value="evidence_update">{t("memChangeEvidence")}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-text-secondary">
              {t("memStanceLabel")}
            </span>
            <select
              value={stance}
              onChange={(e) => setStance(e.target.value as ClaimStance)}
              className="w-full rounded-lg border border-border bg-bg-secondary px-2 py-2 text-xs text-text-primary"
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
        </div>

        <label className="block space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memChangeReasonLabel")}
          </span>
          <textarea
            rows={2}
            required
            value={changeReason}
            onChange={(e) => setChangeReason(e.target.value)}
            placeholder={t("memChangeReasonPlaceholder")}
            className="w-full rounded-lg border border-border bg-bg-secondary p-2.5 text-xs text-text-primary"
          />
        </label>

        <label className="block space-y-1">
          <span className="font-medium text-text-secondary">
            {t("memTriggerRefLabel")}
          </span>
          <input
            type="text"
            value={triggerEvidenceRef}
            onChange={(e) => setTriggerEvidenceRef(e.target.value)}
            className="w-full rounded-lg border border-border bg-bg-secondary px-2.5 py-2 text-xs text-text-primary"
          />
        </label>

        {error && <p className="text-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            {t("memSaveRevisionBtn")}
          </Button>
        </div>
      </form>
    </div>
  );
}
