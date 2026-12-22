"use client";

import { Link2, ChevronDown, ChevronUp } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BacklinkMention } from "@/contracts";

interface NoteBacklinksProps {
  backlinks: BacklinkMention[];
  setBacklinksOpen: React.Dispatch<React.SetStateAction<boolean>>;
  t: ReturnType<typeof useApp>["t"];
  backlinksOpen: boolean;
  handleOpenBacklink: (sourceNoteId: string) => Promise<void>;
}

export function NoteBacklinks({ backlinks, setBacklinksOpen, t, backlinksOpen, handleOpenBacklink }: NoteBacklinksProps) {
  return (
    <>
      {backlinks.length > 0 && (
        <div
          className="border-t shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setBacklinksOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-80"
            style={{ color: "var(--accent)" }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5" />
              <span>
                {t("vaultBacklinks")} ({backlinks.length})
              </span>
            </span>
            {backlinksOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
          {backlinksOpen && (
            <div className="max-h-36 overflow-y-auto px-3 pb-2 space-y-1">
              {backlinks.map((bl) => (
                <button
                  key={bl.linkId}
                  type="button"
                  onClick={() => void handleOpenBacklink(bl.sourceNoteId)}
                  className="block w-full rounded-lg border px-2 py-1.5 text-left text-xs hover:border-[var(--accent)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="font-semibold truncate">{bl.sourceTitle}</div>
                  {bl.contextSnippet && (
                    <div
                      className="text-[11px] line-clamp-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {bl.contextSnippet}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
