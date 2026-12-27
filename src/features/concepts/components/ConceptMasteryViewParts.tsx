"use client";

import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ConceptItem, ConceptMasteryOverview, MasteryTier } from "../schemas";

const TIER_ORDER: MasteryTier[] = [
  "verified",
  "cram_ready",
  "practicing",
  "fragile",
  "unseen",
];

const TIER_STYLES: Record<MasteryTier, { bg: string; color: string }> = {
  verified: { bg: "var(--success-soft)", color: "var(--success)" },
  cram_ready: { bg: "rgba(217, 119, 6, 0.14)", color: "#d97706" },
  practicing: { bg: "var(--accent-soft)", color: "var(--accent)" },
  fragile: { bg: "var(--danger-soft)", color: "var(--danger)" },
  unseen: { bg: "var(--bg-secondary)", color: "var(--text-muted)" },
};

function useTierLabel() {
  const { t } = useApp();
  return (tier: MasteryTier) => {
    if (tier === "verified") return t("masteryTierVerified");
    if (tier === "cram_ready") return t("masteryTierCramReady");
    if (tier === "practicing") return t("masteryTierPracticing");
    if (tier === "fragile") return t("masteryTierFragile");
    return t("masteryTierUnseen");
  };
}

export function MasteryTierFilterSection({
  data,
  selectedTier,
  selectedCourseId,
  selectedDocId,
  onSelectTier,
  onSelectCourseId,
  onSelectDocId,
}: {
  data: ConceptMasteryOverview;
  selectedTier: MasteryTier | "all";
  selectedCourseId: string;
  selectedDocId: string;
  onSelectTier: (tier: MasteryTier | "all") => void;
  onSelectCourseId: (courseId: string) => void;
  onSelectDocId: (docId: string) => void;
}) {
  const { t } = useApp();
  const tierLabel = useTierLabel();

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {TIER_ORDER.map((tier) => {
          const active = selectedTier === tier;
          const style = TIER_STYLES[tier];
          return (
            <button
              key={tier}
              type="button"
              onClick={() => onSelectTier(active ? "all" : tier)}
              className="rounded-xl border p-3 text-left transition-all cursor-pointer"
              style={{
                backgroundColor: active ? style.bg : "var(--bg-elevated)",
                borderColor: active ? style.color : "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-text-secondary">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: style.color }}
                />
                <span>{tierLabel(tier)}</span>
              </div>
              <div className="mt-1 text-xl font-bold text-text-primary tabular-nums">
                {data.tierCounts[tier]}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t("masteryFilterAllCourses")}
            value={selectedCourseId}
            onChange={(e) => onSelectCourseId(e.target.value)}
            className="rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 text-xs outline-none"
          >
            <option value="">{t("masteryFilterAllCourses")}</option>
            {data.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            aria-label={t("masteryFilterAllDocs")}
            value={selectedDocId}
            onChange={(e) => onSelectDocId(e.target.value)}
            className="rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 text-xs outline-none"
          >
            <option value="">{t("masteryFilterAllDocs")}</option>
            {data.documents.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-text-secondary">
          <span>
            {t("masteryCalibrationAvg")}:{" "}
            <strong className="text-text-primary">
              {data.avgCalibrationKappa !== null
                ? `${Math.round(data.avgCalibrationKappa * 100)}%`
                : "—"}
            </strong>
          </span>
          {data.overconfidentConceptsCount > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-danger">
              <AlertTriangle className="h-3.5 w-3.5" />
              {t("masteryIllusionAlert")} ({data.overconfidentConceptsCount})
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

export function ActiveMisconceptionsStrip({
  misconceptions,
  onResolve,
}: {
  misconceptions: ConceptMasteryOverview["activeMisconceptions"];
  onResolve: (conceptId: string, misconceptionId: string) => void;
}) {
  const { t } = useApp();
  return (
    <section className="rounded-xl border border-danger/30 bg-bg-elevated p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-danger">
        <AlertTriangle className="h-4 w-4" />
        <span>
          {t("masteryMisconceptionsTitle")} ({misconceptions.length})
        </span>
      </div>
      <div className="space-y-2">
        {misconceptions.slice(0, 8).map((m) => (
          <div
            key={m.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-text-primary">
                {m.conceptTitle} · {m.patternSummary}
              </div>
              {m.correctModel && <div className="text-text-secondary">{m.correctModel}</div>}
            </div>
            <button
              type="button"
              onClick={() => onResolve(m.conceptId, m.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] font-medium text-success hover:bg-success-soft cursor-pointer"
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>{t("masteryResolveMisconception")}</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ConceptCardGrid({
  concepts,
  onStartTransfer,
  onDelete,
}: {
  concepts: ConceptItem[];
  onStartTransfer: (concept: ConceptItem) => void;
  onDelete: (conceptId: string) => void;
}) {
  const { t, locale } = useApp();
  const tierLabel = useTierLabel();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {concepts.map((c) => {
        const style = TIER_STYLES[c.masteryTier];
        return (
          <article
            key={c.id}
            className="flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-elevated p-4 space-y-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-text-primary leading-snug">
                  {c.title}
                </h3>
                <span
                  className="inline-flex items-center gap-1 shrink-0 rounded-full border border-border-subtle px-2 py-0.5 text-[10.5px] font-semibold text-text-primary"
                  style={{ backgroundColor: style.bg }}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: style.color }}
                  />
                  <span>{tierLabel(c.masteryTier)}</span>
                </span>
              </div>
              {c.shortDefinition && (
                <p className="text-xs text-text-secondary line-clamp-2">
                  {c.shortDefinition}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                <span>
                  {t("masteryScaffoldLabel")} L{c.scaffoldLevel}
                </span>
                {c.calibrationKappa !== null && (
                  <span>· κ {Math.round(c.calibrationKappa * 100)}%</span>
                )}
                {c.prerequisiteGapsCount > 0 && (
                  <span className="font-medium text-danger">
                    · {t("masteryPrereqGap")} ({c.prerequisiteGapsCount})
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px]">
              <Link
                href={`/reader/${c.documentId}?unit=${c.unitIndex}`}
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline truncate"
              >
                <span className="truncate">
                  {c.documentTitle || c.unitLabel} · #{c.unitIndex}
                </span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </Link>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartTransfer(c)}
                  className="rounded-md border border-border-subtle px-2 py-0.5 text-[10.5px] font-medium text-accent hover:bg-accent-soft cursor-pointer"
                >
                  {locale === "vi" ? "Chuyển giao" : "Transfer"}
                </button>
                <button
                  type="button"
                  aria-label={t("delete")}
                  onClick={() => onDelete(c.id)}
                  className="p-1 text-text-muted hover:text-danger cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
