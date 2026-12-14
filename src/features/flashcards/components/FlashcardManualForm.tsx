"use client";

import React from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { FlashcardType } from "@/contracts";

interface FlashcardManualFormProps {
  cardType: FlashcardType;
  front: string;
  back: string;
  onCardTypeChange: (v: FlashcardType) => void;
  onFrontChange: (v: string) => void;
  onBackChange: (v: string) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function FlashcardManualForm({
  cardType,
  front,
  back,
  onCardTypeChange,
  onFrontChange,
  onBackChange,
  onCancel,
  onSubmit,
}: FlashcardManualFormProps) {
  const { t, locale } = useApp();

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div className="flex items-center gap-2 text-xs">
        {(["qa", "cloze"] as const).map((ct) => (
          <button
            key={ct}
            type="button"
            onClick={() => onCardTypeChange(ct)}
            className="rounded-md border px-2 py-0.5 font-medium cursor-pointer"
            style={{
              backgroundColor:
                cardType === ct ? "var(--accent-soft)" : "var(--bg-primary)",
              borderColor:
                cardType === ct ? "var(--accent)" : "var(--border-subtle)",
              color:
                cardType === ct ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {ct === "cloze"
              ? locale === "vi"
                ? "Cloze {{c1::từ}}"
                : "Cloze {{c1::term}}"
              : "Q&A"}
          </button>
        ))}
      </div>
      <div>
        <label className="block text-xs font-medium mb-1">
          {t("frontLabel")}
        </label>
        <textarea
          required
          rows={2}
          value={front}
          onChange={(e) => onFrontChange(e.target.value)}
          placeholder={
            cardType === "cloze"
              ? "VD: Thuật toán {{c1::FSRS}} tối ưu lịch ôn tập giãn cách."
              : ""
          }
          className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
      <div>
        <label className="block text-xs font-medium mb-1">
          {t("backLabel")}
        </label>
        <textarea
          required
          rows={3}
          value={back}
          onChange={(e) => onBackChange(e.target.value)}
          className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border px-3 py-1 text-xs cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          className="rounded-lg px-3 py-1 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {t("save")}
        </button>
      </div>
    </form>
  );
}
