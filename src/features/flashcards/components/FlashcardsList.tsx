"use client";

import { Sparkles, Trash2, Loader2, MapPin, Pencil, Check, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { formatClozeBack, hasClozeSyntax } from "@/lib/learning/cloze";
import type { FlashcardItem } from "../types";
import { ImageOcclusionView } from "./ImageOcclusionView";

interface FlashcardsListProps {
  cards: FlashcardItem[];
  editingId: string | null;
  editFront: string;
  setEditFront: React.Dispatch<React.SetStateAction<string>>;
  editBack: string;
  setEditBack: React.Dispatch<React.SetStateAction<string>>;
  setEditingId: React.Dispatch<React.SetStateAction<string | null>>;
  t: ReturnType<typeof useApp>["t"];
  savingEdit: boolean;
  handleSaveEdit: (id: string) => Promise<void>;
  onNavigate: ((unitIndex: number) => void) | undefined;
  locale: "vi" | "en";
  handleDelete: (id: string) => Promise<void>;
  rewritingId: string | null;
  handleRewriteLeech: (card: FlashcardItem) => Promise<void>;
}

export function FlashcardsList({
  cards, editingId, editFront, setEditFront, editBack, setEditBack, setEditingId, t,
  savingEdit, handleSaveEdit, onNavigate, locale, handleDelete, rewritingId,
  handleRewriteLeech,
}: FlashcardsListProps) {
  return (
    <div className="space-y-2.5">
      {cards.map((card) => {
        const isCloze =
          card.cardType === "cloze" || hasClozeSyntax(card.front);
        const isEditing = editingId === card.id;
        return (
          <div
            key={card.id}
            className="rounded-xl border p-3 space-y-1.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: card.isDue
                ? "var(--accent)"
                : "var(--border-subtle)",
            }}
          >
            {isEditing ? (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={editFront}
                  onChange={(e) => setEditFront(e.target.value)}
                  className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <textarea
                  rows={2}
                  value={editBack}
                  onChange={(e) => setEditBack(e.target.value)}
                  className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <X className="h-3 w-3" />
                    <span>{t("cancel")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={() => void handleSaveEdit(card.id)}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    <Check className="h-3 w-3" />
                    <span>{t("save")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0 font-semibold space-y-1.5">
                    {card.cardType === "image_occlusion" &&
                      card.occlusionData && (
                        <ImageOcclusionView
                          data={card.occlusionData}
                          flipped={false}
                          compact
                        />
                      )}
                    <div>
                      {card.cardType === "image_occlusion" && (
                        <span
                          className="mr-1.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase align-middle"
                          style={{
                            backgroundColor: "rgba(234, 88, 12, 0.14)",
                            color: "#c2410c",
                          }}
                        >
                          Occlusion
                        </span>
                      )}
                      {isCloze && (
                        <span
                          className="mr-1.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase align-middle"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          Cloze
                        </span>
                      )}
                      <NoteMarkdown
                        content={
                          isCloze
                            ? formatClozeBack(card.front)
                            : card.front
                        }
                        onNavigate={onNavigate}
                        compact
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(card.id);
                        setEditFront(card.front);
                        setEditBack(card.back);
                      }}
                      className="p-0.5 cursor-pointer opacity-75 hover:opacity-100"
                      style={{ color: "var(--text-secondary)" }}
                      title={locale === "vi" ? "Sửa thẻ" : "Edit card"}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(card.id)}
                      className="p-0.5 cursor-pointer"
                      style={{ color: "var(--danger)" }}
                      title={t("delete")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div style={{ color: "var(--text-secondary)" }}>
                  <NoteMarkdown
                    content={card.back}
                    onNavigate={onNavigate}
                    compact
                  />
                </div>
                <div
                  className="flex items-center justify-between pt-1 text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <span>
                      {card.isDue
                        ? locale === "vi"
                          ? "Đến hạn ôn"
                          : "Due now"
                        : `Reps: ${card.reps}`}
                      {card.lapses > 0 ? ` · Lapses: ${card.lapses}` : ""}
                    </span>
                    {card.lapses >= 2 && card.cardType !== "image_occlusion" && (
                      <button
                        type="button"
                        disabled={rewritingId === card.id}
                        onClick={() => void handleRewriteLeech(card)}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
                        style={{
                          backgroundColor: "var(--danger-soft)",
                          color: "var(--danger)",
                        }}
                        title={
                          locale === "vi"
                            ? "Thẻ hay quên (Leech) — nhờ AI viết lại dễ nhớ hơn"
                            : "Leech card — ask AI to rewrite more clearly"
                        }
                      >
                        {rewritingId === card.id ? (
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-2.5 w-2.5" />
                        )}
                        <span>
                          {locale === "vi"
                            ? "Leech · AI viết lại"
                            : "Leech · AI Rewrite"}
                        </span>
                      </button>
                    )}
                  </span>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(card.unitIndex)}
                      className="inline-flex items-center gap-0.5 cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      <MapPin className="h-2.5 w-2.5" />
                      <span>{card.unitLabel}</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
