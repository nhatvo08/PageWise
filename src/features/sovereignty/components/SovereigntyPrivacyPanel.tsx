"use client";

import { useState } from "react";
import { Lock, LockOpen, Trash2 } from "lucide-react";
import type { PrivacyScope, ProvenanceOrigin } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import { patchEntityPrivacyOrProvenance, runCascadePurge } from "../api";
import type { SovereigntyOverview } from "../schemas";
import { ProvenanceBadge } from "./ProvenanceBadge";

interface Props {
  overview: SovereigntyOverview;
  busy: boolean;
  onRefresh: () => Promise<void>;
  onMessage: (msg: string, isError?: boolean) => void;
}

type EntityTab = "documents" | "notes" | "courses";

export function SovereigntyPrivacyPanel({
  overview,
  busy,
  onRefresh,
  onMessage,
}: Props) {
  const { t } = useApp();
  const [tab, setTab] = useState<EntityTab>("documents");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [confirmPurgeId, setConfirmPurgeId] = useState<string | null>(null);
  const [vacuumOnPurge, setVacuumOnPurge] = useState(false);

  const entityType =
    tab === "documents" ? "document" : tab === "notes" ? "note" : "course";

  const items: Array<{
    id: string;
    title: string;
    privacyMode: PrivacyScope;
    provenanceOrigin?: ProvenanceOrigin;
  }> =
    tab === "documents"
      ? overview.manageableEntities.documents.map((d) => ({
          ...d,
          provenanceOrigin: "source",
        }))
      : tab === "notes"
        ? overview.manageableEntities.notes
        : overview.manageableEntities.courses;

  async function togglePrivacy(id: string, current: PrivacyScope) {
    setWorkingId(id);
    try {
      const next: PrivacyScope =
        current === "local_only" ? "standard" : "local_only";
      await patchEntityPrivacyOrProvenance({
        entityType,
        entityId: id,
        privacyMode: next,
      });
      onMessage(
        next === "local_only"
          ? t("sovPrivacyLockedMsg")
          : t("sovPrivacyStandardMsg")
      );
      await onRefresh();
    } catch (err) {
      onMessage(
        err instanceof Error ? err.message : t("sovActionFailed"),
        true
      );
    } finally {
      setWorkingId(null);
    }
  }

  async function verifyNoteOrigin(id: string) {
    setWorkingId(id);
    try {
      await patchEntityPrivacyOrProvenance({
        entityType: "note",
        entityId: id,
        verifyProvenance: true,
      });
      onMessage(t("sovVerifySuccessMsg"));
      await onRefresh();
    } catch (err) {
      onMessage(
        err instanceof Error ? err.message : t("sovActionFailed"),
        true
      );
    } finally {
      setWorkingId(null);
    }
  }

  async function executePurge(id: string) {
    setWorkingId(id);
    try {
      const res = await runCascadePurge({
        entityType,
        entityId: id,
        confirmEntityId: id,
        vacuum: vacuumOnPurge,
      });
      setConfirmPurgeId(null);
      onMessage(
        `${t("sovPurgeSuccessMsg")} (${res.removedFilesCount} files, ${res.purgedAiLogsCount} logs)`
      );
      await onRefresh();
    } catch (err) {
      onMessage(
        err instanceof Error ? err.message : t("sovActionFailed"),
        true
      );
    } finally {
      setWorkingId(null);
    }
  }

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-sm">{t("sovPrivacyTitle")}</h3>
          <p className="text-xs text-text-muted">{t("sovPrivacyDesc")}</p>
        </div>
        <div className="inline-flex rounded-lg border border-border bg-bg-secondary p-0.5 text-xs">
          {(["documents", "notes", "courses"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setConfirmPurgeId(null);
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === k
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {k === "documents"
                ? t("sovTabDocuments")
                : k === "notes"
                  ? t("sovTabNotes")
                  : t("sovTabCourses")}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-text-muted">
        <input
          type="checkbox"
          checked={vacuumOnPurge}
          onChange={(e) => setVacuumOnPurge(e.target.checked)}
        />
        <span>{t("sovPurgeVacuumLabel")}</span>
      </label>

      {items.length === 0 ? (
        <p className="rounded-lg bg-bg-secondary p-3 text-xs text-text-muted">
          {t("sovNoEntitiesHint")}
        </p>
      ) : (
        <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => {
            const isLocked = item.privacyMode === "local_only";
            const isConfirming = confirmPurgeId === item.id;
            const disabled = busy || workingId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg-secondary/60 px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="truncate font-medium text-text-primary">
                    {item.title}
                  </div>
                  {item.provenanceOrigin && (
                    <ProvenanceBadge
                      origin={item.provenanceOrigin}
                      privacyMode={item.privacyMode}
                      verifying={disabled}
                      onVerify={
                        tab === "notes" && item.provenanceOrigin === "ai_inferred"
                          ? () => void verifyNoteOrigin(item.id)
                          : undefined
                      }
                    />
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void togglePrivacy(item.id, item.privacyMode)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium disabled:opacity-50 ${
                      isLocked
                        ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                        : "border-border text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {isLocked ? (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isLocked ? t("sovUnlockBtn") : t("sovLockLocalBtn")}
                    </span>
                  </button>

                  {isConfirming ? (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => void executePurge(item.id)}
                        className="rounded-md bg-danger px-2 py-1 font-medium text-white disabled:opacity-50"
                      >
                        {t("sovPurgeConfirmBtn")}
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => setConfirmPurgeId(null)}
                        className="rounded-md border border-border px-2 py-1 text-text-secondary"
                      >
                        {t("cancel")}
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => setConfirmPurgeId(item.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-danger hover:border-danger disabled:opacity-50"
                      title={t("sovPurgeBtn")}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t("sovPurgeBtn")}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
