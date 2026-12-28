"use client";

import { useCallback, useEffect, useState } from "react";
import { Brain, Compass, Loader2, Plus, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import {
  deleteConceptApi,
  extractConceptsApi,
  fetchMasteryOverviewApi,
  updateMisconceptionStatusApi,
} from "../api";
import type { ConceptItem, ConceptMasteryOverview, MasteryTier } from "../schemas";
import { ConceptCreateCard } from "./ConceptCreateCard";
import { ConceptEdgePanel } from "./ConceptEdgePanel";
import { TransferProbeModal } from "./TransferProbeModal";
import {
  ActiveMisconceptionsStrip,
  ConceptCardGrid,
  MasteryTierFilterSection,
} from "./ConceptMasteryViewParts";

export function ConceptMasteryView() {
  const { t, locale } = useApp();
  const [data, setData] = useState<ConceptMasteryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [selectedTier, setSelectedTier] = useState<MasteryTier | "all">("all");
  const [showCreate, setShowCreate] = useState(false);
  const [activeTransferConcept, setActiveTransferConcept] =
    useState<ConceptItem | null>(null);
  const [extracting, setExtracting] = useState<"toc" | "ai" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const overview = await fetchMasteryOverviewApi({
        documentId: selectedDocId || undefined,
        courseId: selectedCourseId || undefined,
        tier: selectedTier,
      });
      setData(overview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load concepts");
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId, selectedDocId, selectedTier]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const targetDocId = selectedDocId || data?.documents[0]?.id || "";

  const handleExtract = async (mode: "toc_fallback" | "lazy_ai") => {
    if (!targetDocId || extracting) return;
    setExtracting(mode === "toc_fallback" ? "toc" : "ai");
    setErrorMsg(null);
    try {
      await extractConceptsApi({
        documentId: targetDocId,
        courseId: selectedCourseId || undefined,
        unitIndex: mode === "lazy_ai" ? 1 : undefined,
        locale,
        mode,
      });
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(null);
    }
  };

  const handleResolveMisconception = async (
    conceptId: string,
    misconceptionId: string
  ) => {
    try {
      await updateMisconceptionStatusApi(conceptId, misconceptionId, "resolved");
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed");
    }
  };

  const handleDeleteConcept = async (conceptId: string) => {
    try {
      await deleteConceptApi(conceptId);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 space-y-6">
      <PageHeader
        icon={Brain}
        title={t("masteryPageTitle")}
        count={data?.totalConcepts ?? 0}
        subtitle={t("masteryPageSubtitle")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {targetDocId && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={extracting === "toc"}
                  onClick={() => void handleExtract("toc_fallback")}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>{t("masterySeedTocBtn")}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={extracting === "ai"}
                  onClick={() => void handleExtract("lazy_ai")}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t("masteryExtractAiBtn")}</span>
                </Button>
              </>
            )}
            {data && data.documents.length > 0 && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowCreate((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t("masteryAddManualBtn")}</span>
              </Button>
            )}
          </div>
        }
      />

      {errorMsg && (
        <div className="rounded-xl bg-danger-soft px-4 py-2.5 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      {showCreate && data && data.documents.length > 0 && (
        <ConceptCreateCard
          documents={data.documents}
          defaultDocumentId={targetDocId}
          onCreated={loadData}
          onCancel={() => setShowCreate(false)}
        />
      )}

      {data && (
        <MasteryTierFilterSection
          data={data}
          selectedTier={selectedTier}
          selectedCourseId={selectedCourseId}
          selectedDocId={selectedDocId}
          onSelectTier={setSelectedTier}
          onSelectCourseId={(courseId) => {
            setSelectedCourseId(courseId);
            setSelectedDocId("");
          }}
          onSelectDocId={(docId) => {
            setSelectedDocId(docId);
            setSelectedCourseId("");
          }}
        />
      )}

      {data && targetDocId && (
        <ConceptEdgePanel
          documentId={targetDocId}
          concepts={data.concepts}
          onConceptsChanged={loadData}
        />
      )}

      {data && data.activeMisconceptions.length > 0 && (
        <ActiveMisconceptionsStrip
          misconceptions={data.activeMisconceptions}
          onResolve={(conceptId, misconceptionId) =>
            void handleResolveMisconception(conceptId, misconceptionId)
          }
        />
      )}

      {loading && !data ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
        </div>
      ) : !data || data.concepts.length === 0 ? (
        <EmptyState
          icon={Brain}
          title={t("masteryEmptyTitle")}
          description={t("masteryEmptyDesc")}
        />
      ) : (
        <ConceptCardGrid
          concepts={data.concepts}
          onStartTransfer={setActiveTransferConcept}
          onDelete={(id) => void handleDeleteConcept(id)}
        />
      )}

      {activeTransferConcept && (
        <TransferProbeModal
          concept={activeTransferConcept}
          onClose={() => setActiveTransferConcept(null)}
          onCompleted={loadData}
        />
      )}
    </main>
  );
}
