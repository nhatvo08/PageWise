"use client";

import dynamic from "next/dynamic";
import { CommandPalette } from "@/components/layout/CommandPalette";
import type { VisionCaptureRequest } from "@/features/vision";
import type { useInstantCapture, useWorkspace } from "@/features/workspace";

const HighlightPopover = dynamic(() =>
  import("@/components/viewer/HighlightPopover").then((m) => m.HighlightPopover)
);
const SelectionQuickCard = dynamic(() =>
  import("@/components/viewer/SelectionQuickCard").then((m) => m.SelectionQuickCard)
);
const VisionQuickCard = dynamic(() =>
  import("@/features/vision").then((m) => m.VisionQuickCard)
);
const ImageOcclusionEditorModal = dynamic(() =>
  import("@/features/flashcards").then((m) => m.ImageOcclusionEditorModal)
);

interface SplitPaneOverlaysProps {
  workspace: ReturnType<typeof useWorkspace>;
  instantCapture: ReturnType<typeof useInstantCapture>;
  paletteOpen: boolean;
  onClosePalette: () => void;
  occlusionCapture: VisionCaptureRequest | null;
  onSetOcclusionCapture: (cap: VisionCaptureRequest | null) => void;
}

export function SplitPaneOverlays({
  workspace,
  instantCapture,
  paletteOpen,
  onClosePalette,
  occlusionCapture,
  onSetOcclusionCapture,
}: SplitPaneOverlaysProps) {
  const {
    doc,
    currentUnit,
    inspectedHighlight,
    closeInspectedHighlight,
    handleUpdateHighlight,
    handleDeleteHighlight,
    handleSelectHighlight,
    handleAskAiFromHighlight,
    handleCreateFlashcardFromHighlight,
    quickCards,
    focusQuickCard,
    toggleQuickCardPin,
    closeQuickCardById,
    handleContinueQuickCardInChat,
    handleSaveToNote,
    bumpFlashcardsRefresh,
    visionCapture,
    closeVisionCapture,
    handleContinueVisionInChat,
    handleCreateFlashcardFromText,
    handleNavigate,
  } = workspace;

  return (
    <>
      {inspectedHighlight && (
        <HighlightPopover
          highlight={inspectedHighlight?.item ?? null}
          anchorRect={inspectedHighlight?.rect ?? null}
          onClose={closeInspectedHighlight}
          onUpdate={handleUpdateHighlight}
          onDelete={handleDeleteHighlight}
          onOpenInStudio={handleSelectHighlight}
          onAskAi={handleAskAiFromHighlight}
          onCreateFlashcard={handleCreateFlashcardFromHighlight}
          onInstantCloze={instantCapture.handleInstantClozeHighlight}
          onInstantConcept={instantCapture.handleInstantConceptHighlight}
        />
      )}

      {instantCapture.toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-xl"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          <span>{instantCapture.toast.message}</span>
          {instantCapture.toast.actionLabel && instantCapture.toast.onAction && (
            <button
              type="button"
              onClick={() => {
                instantCapture.toast?.onAction?.();
                instantCapture.dismissToast();
              }}
              className="rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {instantCapture.toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {quickCards.map((card, idx) => (
        <SelectionQuickCard
          key={card.id}
          documentId={doc.id}
          selection={card.selection}
          action={card.action}
          pinned={card.pinned}
          cascadeIndex={idx}
          zIndex={card.zIndex}
          onFocus={() => focusQuickCard(card.id)}
          onTogglePin={() => toggleQuickCardPin(card.id)}
          onClose={() => closeQuickCardById(card.id)}
          onContinueInChat={handleContinueQuickCardInChat}
          onSaveToNote={handleSaveToNote}
          onFlashcardSaved={bumpFlashcardsRefresh}
        />
      ))}

      {visionCapture && (
        <VisionQuickCard
          documentId={doc.id}
          capture={visionCapture}
          onClose={closeVisionCapture}
          onContinueInChat={handleContinueVisionInChat}
          onSaveToNote={handleSaveToNote}
          onCreateFlashcardFromText={handleCreateFlashcardFromText}
          onOpenImageOcclusion={(cap) => {
            closeVisionCapture();
            onSetOcclusionCapture(cap);
          }}
          onFlashcardSaved={bumpFlashcardsRefresh}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={onClosePalette}
        documentId={doc.id}
        onJumpToUnit={(unitIdx, snippet) => handleNavigate(unitIdx, snippet)}
      />

      {occlusionCapture && (
        <ImageOcclusionEditorModal
          open={Boolean(occlusionCapture)}
          documentId={doc.id}
          unitIndex={occlusionCapture?.unitIndex ?? currentUnit}
          unitLabel={occlusionCapture?.unitLabel ?? ""}
          initialImageDataUrl={occlusionCapture?.imageDataUrl ?? null}
          initialTitle={doc.title}
          onClose={() => onSetOcclusionCapture(null)}
          onCreated={() => bumpFlashcardsRefresh()}
        />
      )}
    </>
  );
}
