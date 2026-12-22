"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, Layers, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatRelativeDate } from "@/lib/utils";
import type { RecentDocumentItem } from "../schemas";

interface ContinueReadingSectionProps {
  documents: RecentDocumentItem[];
}

export function ContinueReadingSection({
  documents,
}: ContinueReadingSectionProps) {
  const { t, locale } = useApp();

  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-tight text-text-primary">
          {t("dashContinueReading")}
        </h2>

        <Link
          href="/library"
          className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover transition-colors"
        >
          <span>{t("dashViewAllLibrary")}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {documents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong bg-bg-primary/60 px-5 py-9 text-center space-y-3">
          <BookOpen className="mx-auto h-7 w-7 text-text-muted" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-text-primary">
              {t("dashEmptyLibraryTitle")}
            </p>
            <p className="text-xs max-w-md mx-auto text-text-secondary">
              {t("dashEmptyLibraryDesc")}
            </p>
          </div>
          <Link
            href="/library?upload=1"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t("dashEmptyLibraryCta")}</span>
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-border-subtle/70">
          {documents.map((doc) => (
            <Link
              key={doc.id}
              href={`/reader/${doc.id}`}
              className="group flex flex-col gap-2.5 py-3.5 -mx-2.5 px-2.5 rounded-lg hover:bg-bg-hover/35 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="rounded border border-border-subtle bg-bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-text-secondary shrink-0">
                      {doc.fileType}
                    </span>
                    <h3 className="text-[13.5px] font-medium text-text-primary truncate group-hover:text-accent transition-colors">
                      {doc.title}
                    </h3>
                  </div>
                  {(doc.author || doc.folder) && (
                    <p className="text-xs text-text-muted truncate pl-0.5">
                      {[doc.author, doc.folder].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>

                <span className="text-[11px] text-text-muted shrink-0 tabular-nums mt-0.5">
                  {formatRelativeDate(doc.lastOpenedAt, locale)}
                </span>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="h-1.5 flex-1 rounded-full bg-bg-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent transition-all"
                    style={{ width: `${doc.readingProgress}%` }}
                  />
                </div>
                <div className="flex items-center gap-2.5 text-[11px] tabular-nums shrink-0 text-text-muted">
                  <span>
                    {t("dashUnitShort")} {doc.currentUnit}/{doc.totalUnits} ({doc.readingProgress}%)
                  </span>
                  {doc.dueFlashcards > 0 && (
                    <span className="inline-flex items-center gap-0.5 font-medium text-accent">
                      <Layers className="h-3 w-3" />
                      {doc.dueFlashcards}
                    </span>
                  )}
                  <span className="font-medium text-accent inline-flex items-center gap-0.5">
                    {t("dashResumeBtn")}
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
