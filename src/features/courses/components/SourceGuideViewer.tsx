"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { generateSourceGuideApi, getSourcePassageApi } from "../api";
import type { CourseSourceGuide, CourseSourcePassagePreview } from "../schemas";
import { SourceGuideBox, SourcePassagePreview } from "./SourceGuideViewerParts";

export interface SourceInspectionTarget {
  documentId: string;
  unitIndex?: number;
  query?: string;
}

interface SourceGuideViewerProps {
  courseId: string;
  target: SourceInspectionTarget;
  onBack: () => void;
  onAskQuestion: (question: string) => void;
}

export function SourceGuideViewer({
  courseId,
  target,
  onBack,
  onAskQuestion,
}: SourceGuideViewerProps) {
  const { locale, t } = useApp();
  const [unitIndex, setUnitIndex] = useState(target.unitIndex || 1);
  const [preview, setPreview] = useState<CourseSourcePassagePreview | null>(null);
  const [guide, setGuide] = useState<CourseSourceGuide | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatingGuide, setGeneratingGuide] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guideError, setGuideError] = useState<string | null>(null);
  const targetDocIdRef = useRef(target.documentId);
  targetDocIdRef.current = target.documentId;

  useEffect(() => {
    setUnitIndex(target.unitIndex || 1);
    setGuideError(null);
    setGeneratingGuide(false);
  }, [target.documentId, target.unitIndex]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    getSourcePassageApi(courseId, target.documentId, unitIndex, target.query)
      .then((res) => {
        if (!cancelled) {
          setPreview(res.preview);
          setGuide(res.preview.guide);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to load source");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, target.documentId, unitIndex, target.query]);

  const handleGenerateGuide = async (force = false) => {
    if (generatingGuide) return;
    const requestedDocId = target.documentId;
    setGeneratingGuide(true);
    setGuideError(null);
    try {
      const res = await generateSourceGuideApi(courseId, requestedDocId, {
        locale,
        force,
      });
      if (targetDocIdRef.current === requestedDocId) {
        setGuide(res.guide);
      }
    } catch (err) {
      if (targetDocIdRef.current === requestedDocId) {
        setGuideError(
          err instanceof Error ? err.message : "Failed to generate source guide"
        );
      }
    } finally {
      if (targetDocIdRef.current === requestedDocId) {
        setGeneratingGuide(false);
      }
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-primary)",
          }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t("nbBackToSources")}</span>
        </button>

        <Link
          href={`/reader/${target.documentId}?unit=${unitIndex}`}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold hover:opacity-85"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <span>{t("nbOpenInReader")}</span>
          <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : errorMsg || !preview ? (
          <div
            className="rounded-xl p-3 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {errorMsg || "Source unavailable"}
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] uppercase font-semibold">
                <span
                  className="rounded px-1.5 py-0.5"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-muted)",
                  }}
                >
                  {preview.fileType}
                </span>
                <span
                  className="rounded px-1.5 py-0.5"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {preview.role}
                </span>
              </div>
              <h3 className="text-sm font-bold leading-snug">{preview.documentTitle}</h3>
            </div>

            <SourceGuideBox
              preview={preview}
              guide={guide}
              generatingGuide={generatingGuide}
              guideError={guideError}
              onGenerateGuide={(force) => void handleGenerateGuide(force)}
              onAskQuestion={onAskQuestion}
            />

            <SourcePassagePreview
              preview={preview}
              unitIndex={unitIndex}
              query={target.query}
              onChangeUnit={setUnitIndex}
            />
          </>
        )}
      </div>
    </div>
  );
}
