"use client";

import React, { useMemo, useState } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";
import { listStarterPlaybookCards, playbooks, type StarterPlaybookCard } from "@/features/chat-extensions";

interface StarterPlaybooksStripProps {
  locale: "vi" | "en";
  onActivatePlaybook: (card: StarterPlaybookCard) => void;
}

export function StarterPlaybooksStrip({
  locale,
  onActivatePlaybook,
}: StarterPlaybooksStripProps) {
  const isVi = locale === "vi";
  const cards = useMemo(() => listStarterPlaybookCards(locale), [locale]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);

  const handleClick = async (card: StarterPlaybookCard) => {
    if (busyId) return;
    setBusyId(card.id);
    try {
      const manifest = playbooks(locale).find((p) => p.id === card.id);
      if (manifest) {
        await fetch("/api/chat/extensions/plugins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ manifest, enabled: true }),
        }).catch(() => {});
      }
      setDoneId(card.id);
      onActivatePlaybook(card);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2 pt-2">
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
        <Sparkles className="h-3 w-3 text-[var(--accent)]" />
        <span>
          {isVi ? "Gói học tập 1 chạm (Starter Playbooks)" : "1-Click Starter Playbooks"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {cards.map((card) => {
          const isBusy = busyId === card.id;
          const isDone = doneId === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleClick(card)}
              className="group flex flex-col items-start rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer hover:border-[var(--accent)] hover:bg-[var(--bg-elevated)] disabled:opacity-60"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                  {card.name}
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {isBusy ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  ) : isDone ? (
                    <Check className="h-2.5 w-2.5" />
                  ) : null}
                  {card.commands[0]}
                </span>
              </div>
              <span className="mt-0.5 text-[11px] line-clamp-1" style={{ color: "var(--text-muted)" }}>
                {card.tagline}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
