"use client";

import { useCallback, useEffect, useState } from "react";
import { BookMarked, GitBranch, History, Loader2, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import { deleteClaimApi, fetchMemoryOverview } from "../api";
import type { ClaimItem, MemoryOverview } from "../schemas";
import { ClaimCreateForm } from "./ClaimCreateForm";
import { ClaimReviseModal } from "./ClaimReviseModal";
import { MemoryEdgesAndContextsPanel } from "./MemoryEdgesAndContextsPanel";

type SubTab = "claims" | "timeline" | "graph";

export function MemoryWorkspaceView() {
  const { t, locale } = useApp();
  const [data, setData] = useState<MemoryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<SubTab>("claims");
  const [showCreate, setShowCreate] = useState(false);
  const [revisingClaim, setRevisingClaim] = useState<ClaimItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchMemoryOverview());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load memory");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-5 py-8 sm:px-8">
      <PageHeader
        icon={BookMarked}
        title={t("memHeading")}
        count={data?.stats.activeClaims ?? 0}
        subtitle={t("memSubtitle")}
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowCreate((v) => !v)}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("memAddClaimBtn")}</span>
          </Button>
        }
      />

      {error && (
        <div className="rounded-xl bg-danger-soft px-4 py-2.5 text-xs text-danger">
          {error}
        </div>
      )}

      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("memStatClaims")}</div>
            <div className="mt-1 text-xl font-semibold">{data.stats.activeClaims}</div>
          </div>
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("memStatRevisions")}</div>
            <div className="mt-1 text-xl font-semibold text-accent">
              {data.stats.totalRevisions}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("memStatCorrections")}</div>
            <div className="mt-1 text-xl font-semibold text-amber-600 dark:text-amber-400">
              {data.stats.correctionsCount}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-bg-secondary/60 p-3.5">
            <div className="text-xs text-text-muted">{t("memStatContradictions")}</div>
            <div className="mt-1 text-xl font-semibold text-rose-600 dark:text-rose-400">
              {data.stats.contradictionsCount}
            </div>
          </div>
        </div>
      )}

      {showCreate && data && (
        <ClaimCreateForm
          linkTargets={data.linkTargets}
          onCreated={loadData}
          onCancel={() => setShowCreate(false)}
        />
      )}

      <div className="flex flex-wrap gap-2 border-b border-border pb-2 text-xs">
        {(
          [
            ["claims", t("memSubTabClaims"), BookMarked],
            ["timeline", t("memSubTabTimeline"), History],
            ["graph", t("memSubTabGraph"), GitBranch],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              subTab === id
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-text-secondary hover:bg-bg-secondary"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
        </div>
      ) : !data ? null : subTab === "claims" ? (
        data.claims.length === 0 ? (
          <EmptyState
            icon={BookMarked}
            title={t("memEmptyClaimsTitle")}
            description={t("memEmptyClaimsDesc")}
          />
        ) : (
          <div className="space-y-3">
            {data.claims.map((claim) => (
              <article
                key={claim.id}
                className="space-y-2 rounded-xl border border-border bg-bg-primary p-4 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-medium text-text-primary">{claim.statement}</p>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-bg-secondary px-2 py-0.5 font-medium">
                      {claim.stance} · {Math.round(claim.confidence * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevisingClaim(claim)}
                      className="rounded-md border border-border px-2 py-1 text-text-secondary hover:border-accent hover:text-accent"
                    >
                      {t("memReviseBtn")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteClaimApi(claim.id).then(loadData)}
                      className="rounded-md border border-border p-1 text-text-muted hover:text-danger"
                      aria-label="Delete claim"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {claim.sourceExcerpt && (
                  <blockquote className="border-l-2 border-border pl-3 text-xs italic text-text-muted">
                    {claim.sourceExcerpt}
                  </blockquote>
                )}
                <div className="flex flex-wrap gap-2 text-[11px] text-text-muted">
                  {claim.domainTag && <span>#{claim.domainTag}</span>}
                  {claim.originDocumentTitle && (
                    <span>Doc: {claim.originDocumentTitle}</span>
                  )}
                  {claim.conceptTitle && <span>Concept: {claim.conceptTitle}</span>}
                  <span>
                    {claim.revisionCount} {t("memRevisionsCountLabel")} ·{" "}
                    {new Date(claim.updatedAt).toLocaleDateString(locale)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )
      ) : subTab === "timeline" ? (
        data.timeline.length === 0 ? (
          <EmptyState
            icon={History}
            title={t("memEmptyTimelineTitle")}
            description={t("memEmptyTimelineDesc")}
          />
        ) : (
          <div className="space-y-3">
            {data.timeline.map((rev) => (
              <div
                key={rev.id}
                className="space-y-2 rounded-xl border border-border bg-bg-primary p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-accent/15 px-2.5 py-0.5 font-semibold text-accent">
                    {rev.changeType}
                  </span>
                  <span className="text-text-muted">
                    {new Date(rev.createdAt).toLocaleString(locale)}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-bg-secondary p-2.5">
                    <div className="text-[10px] uppercase text-text-muted">
                      {t("memBeforeLabel")} ({rev.previousStance} ·{" "}
                      {Math.round(rev.previousConfidence * 100)}%)
                    </div>
                    <p className="mt-1 text-text-secondary">{rev.previousStatement}</p>
                  </div>
                  <div className="rounded-lg bg-bg-secondary p-2.5">
                    <div className="text-[10px] uppercase text-text-muted">
                      {t("memAfterLabel")} ({rev.newStance} ·{" "}
                      {Math.round(rev.newConfidence * 100)}%)
                    </div>
                    <p className="mt-1 font-medium text-text-primary">
                      {rev.newStatement}
                    </p>
                  </div>
                </div>
                <p className="text-text-secondary">
                  <strong>{t("memReasonLabel")}:</strong> {rev.changeReason}
                  {rev.triggerEvidenceRef ? ` (${rev.triggerEvidenceRef})` : ""}
                </p>
              </div>
            ))}
          </div>
        )
      ) : (
        <MemoryEdgesAndContextsPanel data={data} onChanged={loadData} />
      )}

      {revisingClaim && (
        <ClaimReviseModal
          claim={revisingClaim}
          onClose={() => setRevisingClaim(null)}
          onRevised={loadData}
        />
      )}
    </main>
  );
}
