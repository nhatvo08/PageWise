"use client";

import { useCallback, useEffect, useState } from "react";
import { GitBranch, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ConceptItem } from "../schemas";

interface EdgeRow {
  id: string;
  sourceConceptId: string;
  targetConceptId: string;
  sourceTitle: string;
  targetTitle: string;
  relationType: "prerequisite" | "confusable" | "part_of" | "transfers_to";
  rationale: string;
}

interface CandidateRow {
  title: string;
  shortDefinition: string;
  unitIndex: number;
  unitLabel: string;
  sourceQuote: string;
  sourceKind: string;
}

interface ConceptEdgePanelProps {
  documentId: string;
  concepts: ConceptItem[];
  onConceptsChanged: () => Promise<void>;
}

export function ConceptEdgePanel({
  documentId,
  concepts,
  onConceptsChanged,
}: ConceptEdgePanelProps) {
  const { t, locale } = useApp();
  const [edges, setEdges] = useState<EdgeRow[]>([]);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [relationType, setRelationType] = useState<EdgeRow["relationType"]>("prerequisite");
  const [rationale, setRationale] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEdges = useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/concepts/edges?documentId=${encodeURIComponent(documentId)}&includeCandidates=true`
      );
      if (!res.ok) return;
      const data = await res.json();
      setEdges(Array.isArray(data.edges) ? data.edges : []);
      setCandidates(Array.isArray(data.candidates) ? data.candidates : []);
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    void loadEdges();
  }, [loadEdges]);

  const handleCreateEdge = async () => {
    if (!sourceId || !targetId || sourceId === targetId || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/concepts/edges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceConceptId: sourceId,
          targetConceptId: targetId,
          relationType,
          rationale: rationale.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to link concepts");
      setRationale("");
      await loadEdges();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Link failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEdge = async (edgeId: string) => {
    const res = await fetch(`/api/concepts/edges?edgeId=${encodeURIComponent(edgeId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    }
  };

  const handleAcceptCandidate = async (cand: CandidateRow) => {
    const res = await fetch("/api/concepts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId,
        title: cand.title,
        shortDefinition: cand.shortDefinition,
        unitIndex: cand.unitIndex,
        sourceQuote: cand.sourceQuote,
        extractionSource: cand.sourceKind === "highlight_definition" ? "highlight" : "manual",
      }),
    });
    if (res.ok) {
      await onConceptsChanged();
      await loadEdges();
    }
  };

  if (!documentId) return null;

  const docConcepts = concepts.filter((c) => c.documentId === documentId);

  return (
    <section
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h2 className="text-sm font-semibold">{t("conceptGraphManualTitle")}</h2>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-text-muted" />}
        </div>
        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {edges.length} {locale === "vi" ? "liên kết" : "edges"}
        </span>
      </div>

      {error && (
        <p className="rounded-lg bg-danger-soft px-3 py-1.5 text-xs text-danger">
          {error}
        </p>
      )}

      {docConcepts.length >= 2 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="rounded-lg border px-2 py-1.5 bg-[var(--bg-primary)] border-[var(--border-subtle)]"
          >
            <option value="">{t("conceptEdgeSelectSource")}</option>
            {docConcepts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <select
            value={relationType}
            onChange={(e) => setRelationType(e.target.value as EdgeRow["relationType"])}
            className="rounded-lg border px-2 py-1.5 bg-[var(--bg-primary)] border-[var(--border-subtle)]"
          >
            <option value="prerequisite">prerequisite</option>
            <option value="confusable">confusable</option>
            <option value="part_of">part_of</option>
            <option value="transfers_to">transfers_to</option>
          </select>

          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="rounded-lg border px-2 py-1.5 bg-[var(--bg-primary)] border-[var(--border-subtle)]"
          >
            <option value="">{t("conceptEdgeSelectTarget")}</option>
            {docConcepts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder={t("conceptEdgeRationalePlaceholder")}
            className="flex-1 min-w-[140px] rounded-lg border px-2.5 py-1.5 bg-[var(--bg-primary)] border-[var(--border-subtle)] outline-none"
          />

          <button
            type="button"
            disabled={!sourceId || !targetId || sourceId === targetId || saving}
            onClick={() => void handleCreateEdge()}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("conceptEdgeAddBtn")}</span>
          </button>
        </div>
      )}

      {edges.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {edges.map((e) => (
            <div
              key={e.id}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span className="font-semibold">{e.sourceTitle}</span>
              <span
                className="rounded px-1 py-0.5 text-[10px] font-mono"
                style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
              >
                {e.relationType}
              </span>
              <span className="font-semibold">{e.targetTitle}</span>
              <button
                type="button"
                onClick={() => void handleDeleteEdge(e.id)}
                className="ml-0.5 opacity-60 hover:opacity-100 cursor-pointer"
                style={{ color: "var(--danger)" }}
                aria-label="Delete edge"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {candidates.length > 0 && (
        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
            <Sparkles className="h-3 w-3" style={{ color: "#059669" }} />
            <span>{t("conceptCandidatesOfflineTitle")}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {candidates.slice(0, 10).map((cand, idx) => (
              <button
                key={`${cand.title}-${idx}`}
                type="button"
                onClick={() => void handleAcceptCandidate(cand)}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "rgba(16, 185, 129, 0.1)",
                  borderColor: "rgba(16, 185, 129, 0.35)",
                  color: "#059669",
                }}
                title={cand.shortDefinition || cand.sourceQuote}
              >
                <Plus className="h-3 w-3" />
                <span>{cand.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
