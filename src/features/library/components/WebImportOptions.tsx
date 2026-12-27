"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, RefreshCw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UrlRenderMode } from "../schemas";
import { UrlRenderSelect } from "./UrlRenderSelect";

export interface WebImportAdvancedOptions {
  maxForumPages: number;
  maxComments: number;
  archiveImages: boolean;
  autoClassify: boolean;
  pastedHtml?: string;
}

export interface DuplicateMatch {
  id: string;
  title: string;
  sourceUrl: string;
  totalUnits: number;
}

export interface BatchResultRow {
  url: string;
  status: "created" | "updated" | "duplicate" | "failed";
  id?: string;
  title?: string;
  error?: string;
}

export function WebAdvancedOptionsBox({
  busy,
  renderMode,
  maxForumPages,
  maxComments,
  archiveImages,
  autoClassify,
  onRenderModeChange,
  onMaxForumPagesChange,
  onMaxCommentsChange,
  onArchiveImagesChange,
  onAutoClassifyChange,
}: {
  busy: boolean;
  renderMode: UrlRenderMode;
  maxForumPages: number;
  maxComments: number;
  archiveImages: boolean;
  autoClassify: boolean;
  onRenderModeChange: (v: UrlRenderMode) => void;
  onMaxForumPagesChange: (v: number) => void;
  onMaxCommentsChange: (v: number) => void;
  onArchiveImagesChange: (v: boolean) => void;
  onAutoClassifyChange: (v: boolean) => void;
}) {
  const { t } = useApp();
  return (
    <div className="space-y-3 rounded-xl border border-border-subtle bg-bg-primary/70 p-3 text-xs">
      <UrlRenderSelect value={renderMode} onChange={onRenderModeChange} disabled={busy} />
      <div className="grid grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="block text-text-secondary">{t("webForumPagesLabel")} (1–5)</span>
          <input
            type="number"
            min={1}
            max={5}
            disabled={busy}
            value={maxForumPages}
            onChange={(e) => onMaxForumPagesChange(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
            className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-text-secondary">{t("webMaxCommentsLabel")}</span>
          <input
            type="number"
            min={10}
            max={300}
            step={10}
            disabled={busy}
            value={maxComments}
            onChange={(e) => onMaxCommentsChange(Math.max(10, Math.min(300, Number(e.target.value) || 100)))}
            className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={archiveImages}
            disabled={busy}
            onChange={(e) => onArchiveImagesChange(e.target.checked)}
            className="accent-accent"
          />
          <span>{t("webArchiveImagesLabel")}</span>
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={autoClassify}
            disabled={busy}
            onChange={(e) => onAutoClassifyChange(e.target.checked)}
            className="accent-accent"
          />
          <span>{t("webAiAutoTagLabel")}</span>
        </label>
      </div>
    </div>
  );
}

export function ImportFeedbackBanners({
  busy,
  duplicateMatch,
  batchResults,
  onResolveDuplicate,
}: {
  busy: boolean;
  duplicateMatch?: DuplicateMatch | null;
  batchResults: BatchResultRow[];
  onResolveDuplicate?: (action: "update" | "create") => void;
}) {
  const { t } = useApp();
  return (
    <>
      {duplicateMatch && onResolveDuplicate && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent bg-accent-soft/40 px-4 py-3 text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-accent">{t("webDuplicateTitle")}</p>
            <p className="truncate text-text-secondary">{duplicateMatch.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/reader/${duplicateMatch.id}`}
              className="rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 font-medium hover:border-accent"
            >
              {t("webDuplicateOpen")}
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => onResolveDuplicate("update")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t("webDuplicateUpdate")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onResolveDuplicate("create")}
              className="cursor-pointer rounded-lg border border-border-subtle bg-bg-elevated px-3 py-1.5 font-medium hover:border-accent"
            >
              {t("webDuplicateCreateCopy")}
            </button>
          </div>
        </div>
      )}

      {batchResults.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-border-subtle bg-bg-primary p-3 text-xs">
          <p className="font-semibold text-text-primary">{t("webBatchDone")}</p>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {batchResults.map((row) => (
              <li key={row.url} className="flex items-center justify-between gap-2">
                <span className="truncate text-text-secondary">{row.title || row.url}</span>
                <span
                  className={`shrink-0 font-medium ${
                    row.status === "failed"
                      ? "text-danger"
                      : row.status === "duplicate"
                        ? "text-amber-600"
                        : "text-emerald-600"
                  }`}
                >
                  {row.status === "created" || row.status === "updated" ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {row.status}
                    </span>
                  ) : (
                    row.error || row.status
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
