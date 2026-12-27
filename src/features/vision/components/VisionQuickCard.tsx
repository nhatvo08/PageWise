"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, NoteSourceType } from "@/contracts";
import { analyzeVisionImageApi } from "../api";
import type { VisionAction, VisionCaptureRequest } from "../schemas";
import { VisionActions } from "./VisionActions";
import {
  getVisionActions,
  VisionQuickCardFooter,
  VisionQuickCardHeader,
} from "./VisionQuickCardParts";

interface VisionQuickCardProps {
  documentId: string;
  capture: VisionCaptureRequest | null;
  onClose: () => void;
  onContinueInChat: (payload: {
    imageDataUrl: string;
    prompt: string;
    unitIndex: number;
  }) => void;
  onSaveToNote: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: NoteSourceType;
  }) => Promise<NoteItem | null>;
  onCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onOpenImageOcclusion?: (capture: VisionCaptureRequest) => void;
  onFlashcardSaved?: () => void;
}

export function VisionQuickCard({
  documentId,
  capture,
  onClose,
  onContinueInChat,
  onSaveToNote,
  onCreateFlashcardFromText,
  onOpenImageOcclusion,
  onFlashcardSaved,
}: VisionQuickCardProps) {
  const { t, locale } = useApp();
  const [action, setAction] = useState<VisionAction>("explain_diagram");
  const [customPrompt, setCustomPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMd, setResultMd] = useState("");
  const [flashcard, setFlashcard] = useState<{ front: string; back: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [savedCard, setSavedCard] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const reqIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reqIdRef.current += 1;
    };
  }, []);

  const runAnalysis = async (
    targetCapture: VisionCaptureRequest,
    nextAction: VisionAction,
    promptOverride?: string
  ) => {
    const reqId = ++reqIdRef.current;
    setAction(nextAction);
    setLoading(true);
    setError(null);
    setResultMd("");
    setFlashcard(null);
    setSavedNote(false);
    setSavedCard(false);

    try {
      const res = await analyzeVisionImageApi({
        documentId,
        unitIndex: targetCapture.unitIndex,
        unitLabel: targetCapture.unitLabel,
        action: nextAction,
        imageDataUrl: targetCapture.imageDataUrl,
        customPrompt: promptOverride ?? customPrompt,
        locale,
      });
      if (!mountedRef.current || reqId !== reqIdRef.current) return;
      setResultMd(res.markdown || "");
      setFlashcard(res.flashcard || null);
    } catch (err) {
      if (!mountedRef.current || reqId !== reqIdRef.current) return;
      setError(err instanceof Error ? err.message : "Vision analysis failed");
    } finally {
      if (mountedRef.current && reqId === reqIdRef.current) setLoading(false);
    }
  };

  const runAnalysisRef = useRef(runAnalysis);
  runAnalysisRef.current = runAnalysis;

  useEffect(() => {
    if (!capture) {
      reqIdRef.current += 1;
      return;
    }
    const initAction = capture.initialAction || "explain_diagram";
    setCustomPrompt("");
    void runAnalysisRef.current(capture, initAction, "");
  }, [capture]);

  if (!capture) return null;

  const handleSaveCardDirect = async () => {
    if (savingCard || savedCard) return;
    if (!flashcard) {
      onCreateFlashcardFromText(
        locale === "vi"
          ? `Giải thích hình ảnh tại ${capture.unitLabel}`
          : `Explain visual at ${capture.unitLabel}`,
        resultMd.slice(0, 1400),
        capture.unitIndex
      );
      onClose();
      return;
    }

    setSavingCard(true);
    setError(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          front: flashcard.front,
          back: flashcard.back,
          unitIndex: capture.unitIndex,
          unitLabel: capture.unitLabel,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          data.error ||
            (locale === "vi" ? "Không thể lưu thẻ nhớ." : "Failed to save flashcard.")
        );
      }
      if (mountedRef.current) setSavedCard(true);
      onFlashcardSaved?.();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể lưu thẻ nhớ."
              : "Failed to save flashcard."
        );
      }
    } finally {
      if (mountedRef.current) setSavingCard(false);
    }
  };

  const handleSaveNote = async () => {
    if (savingNote || savedNote || !resultMd.trim()) return;
    setSavingNote(true);
    setError(null);
    try {
      const title =
        locale === "vi"
          ? `Phân tích hình ảnh — ${capture.unitLabel}`
          : `Visual Analysis — ${capture.unitLabel}`;
      const created = await onSaveToNote({
        title,
        content: resultMd,
        unitIndex: capture.unitIndex,
        sourceType: "ai_chat",
      });
      if (mountedRef.current) {
        if (created) setSavedNote(true);
        else setError(locale === "vi" ? "Không thể lưu ghi chú." : "Failed to save note.");
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể lưu ghi chú."
              : "Failed to save note."
        );
      }
    } finally {
      if (mountedRef.current) setSavingNote(false);
    }
  };

  const actions = getVisionActions(locale);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.48)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <VisionQuickCardHeader unitLabel={capture.unitLabel} onClose={onClose} />

        <VisionActions
          capture={capture}
          actions={actions}
          action={action}
          loading={loading}
          runAnalysis={runAnalysis}
          onOpenImageOcclusion={onOpenImageOcclusion}
          locale={locale}
          customPrompt={customPrompt}
          setCustomPrompt={setCustomPrompt}
          error={error}
          resultMd={resultMd}
        />

        <VisionQuickCardFooter
          locale={locale}
          t={t}
          resultMd={resultMd}
          copied={copied}
          savedNote={savedNote}
          savingNote={savingNote}
          savedCard={savedCard}
          savingCard={savingCard}
          onSendToChat={() => {
            onContinueInChat({
              imageDataUrl: capture.imageDataUrl,
              prompt:
                customPrompt.trim() ||
                (locale === "vi"
                  ? `Hãy giải thích chi tiết thêm về hình ảnh này tại ${capture.unitLabel}.`
                  : `Explain this image from ${capture.unitLabel} in more detail.`),
              unitIndex: capture.unitIndex,
            });
            onClose();
          }}
          onCopy={() => {
            navigator.clipboard?.writeText(resultMd)?.catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          onSaveNote={() => void handleSaveNote()}
          onSaveCard={() => void handleSaveCardDirect()}
        />
      </div>
    </div>
  );
}
