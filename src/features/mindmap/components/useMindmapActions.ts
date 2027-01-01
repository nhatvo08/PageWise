"use client";

import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { SummaryFormat } from "@/contracts";
import type { SummaryRecord } from "./MindmapPanel";

function buildGenerateSummaryPayload(opts: {
  documentId: string;
  scope: "book" | "unit";
  format: SummaryFormat;
  currentUnit: number;
  locale: string;
  forceRegenerate: boolean;
  active: SummaryRecord | null;
}) {
  const { forceRegenerate, active } = opts;
  const targetScope =
    forceRegenerate && active
      ? active.scopeKey.startsWith("book")
        ? "book"
        : "unit"
      : opts.scope;
  const targetFormat =
    forceRegenerate && active?.format ? active.format : opts.format;
  const unitMatch =
    forceRegenerate && active ? active.scopeKey.match(/^unit-(\d+)/) : null;
  const targetUnit = unitMatch ? Number(unitMatch[1]) : opts.currentUnit;

  return {
    documentId: opts.documentId,
    scope: targetScope,
    format: targetFormat,
    unitIndex: targetUnit,
    forceRegenerate,
    locale: opts.locale,
  };
}

async function callSummaryEndpoint(
  method: "POST" | "PATCH",
  body: Record<string, unknown>,
  fallbackError: string
): Promise<{ summary?: { id?: string } }> {
  const res = await fetch("/api/summaries", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    summary?: { id?: string };
  };
  if (!res.ok) throw new Error(data.error || fallbackError);
  return data;
}

interface MindmapActionsParams {
  documentId: string;
  scope: "book" | "unit";
  format: SummaryFormat;
  currentUnit: number;
  locale: string;
  active: SummaryRecord | null;
  loadSummaries: () => Promise<void>;
  setActiveId: Dispatch<SetStateAction<string>>;
  setConfirmRegenerate: Dispatch<SetStateAction<boolean>>;
  setErrorMsg: Dispatch<SetStateAction<string | null>>;
}

export function useMindmapActions(params: MindmapActionsParams) {
  const {
    documentId,
    scope,
    format,
    currentUnit,
    locale,
    active,
    loadSummaries,
    setActiveId,
    setConfirmRegenerate,
    setErrorMsg,
  } = params;

  const [generating, setGenerating] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [editingManual, setEditingManual] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [repairing, setRepairing] = useState(false);

  const handleGenerate = async (forceRegenerate = false) => {
    setConfirmRegenerate(false);
    setGenerating(true);
    setErrorMsg(null);
    try {
      const payload = buildGenerateSummaryPayload({
        documentId,
        scope,
        format,
        currentUnit,
        locale,
        forceRegenerate,
        active,
      });
      const data = await callSummaryEndpoint("POST", payload, "Summary generation failed");
      await loadSummaries();
      if (data.summary?.id) setActiveId(data.summary.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateDeterministic = async () => {
    setConfirmRegenerate(false);
    setEditingManual(false);
    setGenerating(true);
    setErrorMsg(null);
    try {
      const data = await callSummaryEndpoint(
        "POST",
        { mode: "deterministic", documentId, scope, format, unitIndex: currentUnit, locale },
        "Local summary failed"
      );
      await loadSummaries();
      if (data.summary?.id) setActiveId(data.summary.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setGenerating(false);
    }
  };

  const handleUpgradeWithAi = async () => {
    if (!active || upgrading) return;
    setUpgrading(true);
    setErrorMsg(null);
    try {
      await callSummaryEndpoint(
        "POST",
        { mode: "upgrade", summaryId: active.id, locale },
        "AI deepen failed"
      );
      await loadSummaries();
      setEditingManual(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI deepen failed");
    } finally {
      setUpgrading(false);
    }
  };

  const handleSaveManual = async (patch: { summaryMarkdown: string; mermaidCode: string }) => {
    if (!active || savingManual) return;
    setSavingManual(true);
    setErrorMsg(null);
    try {
      await callSummaryEndpoint(
        "PATCH",
        { action: "update_manual", summaryId: active.id, ...patch },
        "Manual save failed"
      );
      await loadSummaries();
      setEditingManual(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingManual(false);
    }
  };

  const handleRepairMermaid = async (errorMessage: string) => {
    if (!active || repairing) return;
    setRepairing(true);
    setErrorMsg(null);
    try {
      await callSummaryEndpoint(
        "POST",
        { action: "repair_mermaid", summaryId: active.id, errorMessage },
        "Repair failed"
      );
      await loadSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Repair failed");
    } finally {
      setRepairing(false);
    }
  };

  return {
    generating,
    upgrading,
    editingManual,
    setEditingManual,
    savingManual,
    repairing,
    handleGenerate,
    handleGenerateDeterministic,
    handleUpgradeWithAi,
    handleSaveManual,
    handleRepairMermaid,
  };
}
