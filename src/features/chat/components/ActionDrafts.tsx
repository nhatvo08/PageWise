"use client";

import React from "react";
import type { ChatActionCardData } from "../types";

interface ActionDraftsProps {
  data: ChatActionCardData;
  draftCards: { front: string; back: string; unitIndex: number; cardType?: 'qa' | 'cloze'; }[];
  selectedCardIndices: Set<number>;
  status: 'saved' | 'pending' | 'saving' | 'dismissed' | 'error';
  setSelectedCardIndices: React.Dispatch<React.SetStateAction<Set<number>>>;
  editing: boolean;
  setDraftCards: React.Dispatch<React.SetStateAction<{ front: string; back: string; unitIndex: number; cardType?: 'qa' | 'cloze'; }[]>>;
}

export function ActionDrafts({
  data, draftCards, selectedCardIndices, status, setSelectedCardIndices, editing,
  setDraftCards,
}: ActionDraftsProps) {
  return (
    <>
      {data.kind === "create_flashcards" && (
        <div className="space-y-1.5 max-h-64 overflow-y-auto pw-chat-scroll-subtle pr-1">
          {draftCards.map((c, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-lg border p-2"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="checkbox"
                checked={selectedCardIndices.has(idx)}
                disabled={status === "saved"}
                onChange={(e) => {
                  setSelectedCardIndices((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(idx);
                    else next.delete(idx);
                    return next;
                  });
                }}
                className="mt-0.5 accent-[var(--accent)]"
              />
              <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                {editing ? (
                  <>
                    <input
                      type="text"
                      value={c.front}
                      onChange={(e) =>
                        setDraftCards((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, front: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded border px-1.5 py-0.5 font-semibold outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <textarea
                      rows={2}
                      value={c.back}
                      onChange={(e) =>
                        setDraftCards((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, back: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded border px-1.5 py-0.5 outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    />
                  </>
                ) : (
                  <>
                    <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      Q: {c.front}
                    </div>
                    <div style={{ color: "var(--text-secondary)" }}>A: {c.back}</div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
