"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import {
  createKnowledgeEdgeApi,
  deleteKnowledgeEdgeApi,
  upsertAcquisitionContextApi,
} from "../api";
import type {
  KnowledgeEdgeRelation,
  MemoryEntityType,
  MemoryOverview,
  ReadingIntent,
} from "../schemas";

interface Props {
  data: MemoryOverview;
  onChanged: () => Promise<void>;
}

interface EntityOption {
  value: string;
  type: MemoryEntityType;
  id: string;
  label: string;
}

function MemoryEdgesSection({
  options,
  edges,
  onChanged,
}: {
  options: EntityOption[];
  edges: MemoryOverview["edges"];
  onChanged: () => Promise<void>;
}) {
  const { t } = useApp();
  const [srcVal, setSrcVal] = useState(options[0]?.value ?? "");
  const [tgtVal, setTgtVal] = useState(options[1]?.value ?? "");
  const [relationType, setRelationType] = useState<KnowledgeEdgeRelation>("supports");
  const [rationale, setRationale] = useState("");
  const [edgeBusy, setEdgeBusy] = useState(false);

  async function handleAddEdge(e: React.FormEvent) {
    e.preventDefault();
    const src = options.find((o) => o.value === srcVal);
    const tgt = options.find((o) => o.value === tgtVal);
    if (!src || !tgt || src.value === tgt.value) return;
    setEdgeBusy(true);
    try {
      await createKnowledgeEdgeApi({
        sourceType: src.type,
        sourceId: src.id,
        targetType: tgt.type,
        targetId: tgt.id,
        relationType,
        rationale: rationale.trim(),
        provenanceOrigin: "human",
      });
      setRationale("");
      await onChanged();
    } finally {
      setEdgeBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-border p-4 text-xs">
      <h3 className="font-semibold text-sm">{t("memEdgesTitle")}</h3>
      <form onSubmit={(e) => void handleAddEdge(e)} className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            value={srcVal}
            onChange={(e) => setSrcVal(e.target.value)}
            aria-label={t("memSourceEntityLabel")}
            className="rounded-lg border border-border bg-bg-primary px-2 py-2 text-xs"
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            value={tgtVal}
            onChange={(e) => setTgtVal(e.target.value)}
            aria-label={t("memTargetEntityLabel")}
            className="rounded-lg border border-border bg-bg-primary px-2 py-2 text-xs"
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={relationType}
            onChange={(e) => setRelationType(e.target.value as KnowledgeEdgeRelation)}
            aria-label={t("memRelationLabel")}
            className="rounded-lg border border-border bg-bg-primary px-2 py-2 text-xs"
          >
            <option value="supports">{t("memRelSupports")}</option>
            <option value="contradicts">{t("memRelContradicts")}</option>
            <option value="refines">{t("memRelRefines")}</option>
            <option value="supersedes">{t("memRelSupersedes")}</option>
            <option value="inspired_by">{t("memRelInspiredBy")}</option>
            <option value="evidence_for">{t("memRelEvidenceFor")}</option>
          </select>
          <input
            type="text"
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            placeholder={t("memRationalePlaceholder")}
            className="min-w-0 flex-1 rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="primary"
            loading={edgeBusy}
            disabled={options.length < 2 || srcVal === tgtVal}
          >
            {t("memAddEdgeBtn")}
          </Button>
        </div>
      </form>

      <div className="space-y-2 pt-2">
        {edges.map((edge) => (
          <div
            key={edge.id}
            className="flex items-start justify-between gap-2 rounded-lg bg-bg-secondary p-2.5"
          >
            <div className="space-y-0.5 min-w-0">
              <div className="font-medium text-text-primary">
                {edge.sourceLabel}{" "}
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${
                    edge.relationType === "contradicts"
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                      : "bg-accent/15 text-accent"
                  }`}
                >
                  {edge.relationType}
                </span>{" "}
                {edge.targetLabel}
              </div>
              {edge.rationale && <p className="text-text-muted">{edge.rationale}</p>}
            </div>
            <button
              type="button"
              onClick={() => void deleteKnowledgeEdgeApi(edge.id).then(onChanged)}
              className="text-text-muted hover:text-danger"
              aria-label="Delete link"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function MemoryContextsSection({
  docNoteOptions,
  contexts,
  onChanged,
}: {
  docNoteOptions: EntityOption[];
  contexts: MemoryOverview["contexts"];
  onChanged: () => Promise<void>;
}) {
  const { t } = useApp();
  const [ctxEntity, setCtxEntity] = useState(docNoteOptions[0]?.value ?? "");
  const [projectOrGoal, setProjectOrGoal] = useState("");
  const [guidingQuestion, setGuidingQuestion] = useState("");
  const [readingIntent, setReadingIntent] = useState<ReadingIntent>("explore");
  const [ctxBusy, setCtxBusy] = useState(false);

  async function handleSaveContext(e: React.FormEvent) {
    e.preventDefault();
    const target = docNoteOptions.find((o) => o.value === ctxEntity);
    if (!target) return;
    setCtxBusy(true);
    try {
      await upsertAcquisitionContextApi({
        entityType: target.type === "document" ? "document" : "note",
        entityId: target.id,
        projectOrGoal: projectOrGoal.trim(),
        guidingQuestion: guidingQuestion.trim(),
        readingIntent,
        mentalStateNote: "",
      });
      setProjectOrGoal("");
      setGuidingQuestion("");
      await onChanged();
    } finally {
      setCtxBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-border p-4 text-xs">
      <h3 className="font-semibold text-sm">{t("memContextsTitle")}</h3>
      <form onSubmit={(e) => void handleSaveContext(e)} className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            value={ctxEntity}
            onChange={(e) => setCtxEntity(e.target.value)}
            aria-label={t("memContextEntityLabel")}
            className="rounded-lg border border-border bg-bg-primary px-2 py-2 text-xs"
          >
            {docNoteOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            value={readingIntent}
            onChange={(e) => setReadingIntent(e.target.value as ReadingIntent)}
            aria-label={t("memIntentLabel")}
            className="rounded-lg border border-border bg-bg-primary px-2 py-2 text-xs"
          >
            <option value="explore">{t("memIntentExplore")}</option>
            <option value="solve_problem">{t("memIntentSolve")}</option>
            <option value="verify_claim">{t("memIntentVerify")}</option>
            <option value="exam_prep">{t("memIntentExam")}</option>
            <option value="deep_synthesis">{t("memIntentSynthesis")}</option>
          </select>
        </div>
        <input
          type="text"
          value={projectOrGoal}
          onChange={(e) => setProjectOrGoal(e.target.value)}
          placeholder={t("memContextGoalPlaceholder")}
          className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs"
        />
        <input
          type="text"
          value={guidingQuestion}
          onChange={(e) => setGuidingQuestion(e.target.value)}
          placeholder={t("memContextQuestionPlaceholder")}
          className="w-full rounded-lg border border-border bg-bg-primary px-2.5 py-2 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          variant="primary"
          loading={ctxBusy}
          disabled={docNoteOptions.length === 0}
        >
          {t("memSaveContextBtn")}
        </Button>
      </form>

      <div className="space-y-2 pt-2">
        {contexts.map((ctx) => (
          <div key={ctx.id} className="rounded-lg bg-bg-secondary p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-text-primary truncate">
                {ctx.entityTitle}
              </span>
              <span className="rounded-full bg-bg-primary px-2 py-0.5 text-[10px] text-text-muted">
                {ctx.readingIntent}
              </span>
            </div>
            {ctx.projectOrGoal && <p className="text-text-secondary">{ctx.projectOrGoal}</p>}
            {ctx.guidingQuestion && (
              <p className="italic text-text-muted">“{ctx.guidingQuestion}”</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function MemoryEdgesAndContextsPanel({ data, onChanged }: Props) {
  const options: EntityOption[] = [
    ...data.claims.map((c) => ({
      value: `claim:${c.id}`,
      type: "claim" as const,
      id: c.id,
      label: `[Claim] ${c.statement.slice(0, 60)}`,
    })),
    ...data.linkTargets.concepts.map((c) => ({
      value: `concept:${c.id}`,
      type: "concept" as const,
      id: c.id,
      label: `[Concept] ${c.title}`,
    })),
    ...data.linkTargets.documents.map((d) => ({
      value: `document:${d.id}`,
      type: "document" as const,
      id: d.id,
      label: `[Doc] ${d.title}`,
    })),
    ...data.linkTargets.notes.map((n) => ({
      value: `note:${n.id}`,
      type: "note" as const,
      id: n.id,
      label: `[Note] ${n.title}`,
    })),
  ];
  const docNoteOptions = options.filter(
    (o) => o.type === "document" || o.type === "note"
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <MemoryEdgesSection options={options} edges={data.edges} onChanged={onChanged} />
      <MemoryContextsSection
        docNoteOptions={docNoteOptions}
        contexts={data.contexts}
        onChanged={onChanged}
      />
    </div>
  );
}
