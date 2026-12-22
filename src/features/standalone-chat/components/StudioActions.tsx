"use client";

import { ChevronRight, Layers } from "lucide-react";
import { type CanvasArtifact } from "@/features/chat";
import type { StudioArtifact } from "@/features/artifacts";

interface StudioActionsProps {
  studioArtifacts: StudioArtifact[];
  onOpenArtifact: (artifact: CanvasArtifact) => void;
  locale: 'vi' | 'en';
}

export function StudioActions({ studioArtifacts, onOpenArtifact, locale }: StudioActionsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5">
      {studioArtifacts.map((art) => (
        <button
          key={art.id}
          type="button"
          onClick={() =>
            onOpenArtifact({
              id: art.id,
              title: art.title,
              language:
                art.kind === "html" ||
                art.kind === "svg" ||
                art.kind === "mermaid" ||
                art.kind === "csv" ||
                art.kind === "json"
                  ? art.kind
                  : "code",
              codeLang: art.kind === "react" ? "react" : art.codeLang,
              code: art.code,
            })
          }
          className="group flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left cursor-pointer transition-all hover:border-[var(--accent)] hover:shadow-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            color: "var(--text-primary)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl shrink-0 transition-transform group-hover:scale-105"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Layers className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">
                {art.title}
              </div>
              <div
                className="text-[11px] flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="font-mono uppercase">
                  {art.kind === "react" ? "React" : art.codeLang}
                </span>
                <span>·</span>
                <span>
                  {locale === "vi"
                    ? "Bấm để mở Artifact"
                    : "Click to open Artifact"}
                </span>
              </div>
            </div>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
            style={{ color: "var(--accent)" }}
          />
        </button>
      ))}
    </div>
  );
}
