"use client";

import Link from "next/link";
import { AlertTriangle, BookOpen, EyeOff, Loader2, MapPin, RotateCcw, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { FlashcardItem } from "../types";

interface ReviewHeaderProps {
  showDocumentLink: boolean;
  card: FlashcardItem;
  dueCount: number;
  t: ReturnType<typeof useApp>["t"];
  isCloze: boolean;
  isOcclusion: boolean;
  isRequeued: boolean;
  locale: "vi" | "en";
  onRewriteLeech: (() => void) | undefined;
  assistLoading: 'hint' | 'grade_recall' | 'rewrite_leech' | null;
  submittingRating: boolean;
  onSuspendCard: (() => void) | undefined;
  canUndo: boolean;
  onUndo: (() => void) | undefined;
  onNavigate: ((unitIndex: number) => void) | undefined;
}

export function ReviewHeader({
  showDocumentLink, card, dueCount, t, isCloze, isOcclusion, isRequeued, locale,
  onRewriteLeech, assistLoading, submittingRating, onSuspendCard, canUndo, onUndo, onNavigate,
}: ReviewHeaderProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 text-xs"
      style={{ color: "var(--text-muted)" }}
    >
      <span className="flex flex-wrap items-center gap-1.5">
        {showDocumentLink && card.documentTitle ? (
          <Link
            href={`/reader/${card.documentId}?unit=${card.unitIndex}`}
            className="inline-flex items-center gap-1 font-medium hover:underline"
            style={{ color: "var(--accent)" }}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>
              {card.documentTitle} · {card.unitLabel}
            </span>
          </Link>
        ) : (
          <span>
            FSRS · {dueCount} {t("dueCount")}
          </span>
        )}
        {isCloze && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            CLOZE
          </span>
        )}
        {isOcclusion && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: "rgba(234, 88, 12, 0.14)",
              color: "#c2410c",
            }}
          >
            OCCLUSION
          </span>
        )}
        {isRequeued && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {locale === "vi" ? "Ôn lại trong phiên" : "Re-queued"}
          </span>
        )}
        {card.isLeech && (
          <span
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: "rgba(217, 119, 6, 0.16)",
              color: "#b45309",
            }}
            title={
              locale === "vi"
                ? `Thẻ khó nhớ (${card.lapses} lần quên) — nên dùng AI viết lại dễ nhớ hơn`
                : `Leech card (${card.lapses} lapses) — rewrite with AI to make it easier to remember`
            }
          >
            <AlertTriangle className="h-2.5 w-2.5" />
            <span>LEECH ({card.lapses})</span>
          </span>
        )}
      </span>

      <div className="flex items-center gap-1.5">
        {card.isLeech && onRewriteLeech && card.cardType !== "image_occlusion" && (
          <button
            type="button"
            disabled={assistLoading !== null || submittingRating}
            onClick={onRewriteLeech}
            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
            style={{
              backgroundColor: "rgba(217, 119, 6, 0.12)",
              borderColor: "rgba(217, 119, 6, 0.45)",
              color: "#b45309",
            }}
          >
            {assistLoading === "rewrite_leech" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>
              {locale === "vi" ? "AI viết lại" : "AI Rewrite"}
            </span>
          </button>
        )}
        {onSuspendCard && (
          <button
            type="button"
            disabled={submittingRating}
            onClick={onSuspendCard}
            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
            title={
              locale === "vi"
                ? "Tạm ẩn thẻ này khỏi hàng đợi ôn"
                : "Suspend card from review queue"
            }
          >
            <EyeOff className="h-3 w-3" />
          </button>
        )}
        {canUndo && onUndo && (
          <button
            type="button"
            disabled={submittingRating}
            onClick={onUndo}
            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={locale === "vi" ? "Hoàn tác (Z)" : "Undo (Z)"}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{locale === "vi" ? "Hoàn tác" : "Undo"}</span>
          </button>
        )}
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate(card.unitIndex)}
            className="inline-flex items-center gap-1 cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <MapPin className="h-3 w-3" />
            <span>{card.unitLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
