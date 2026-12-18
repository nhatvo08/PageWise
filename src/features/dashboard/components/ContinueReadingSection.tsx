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
    <section
      className="rounded-2xl border p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h2 className="text-sm font-semibold tracking-tight">
            {t("dashContinueReading")}
          </h2>
        </div>

        <Link
          href="/library"
          className="inline-flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-80"
          style={{ color: "var(--accent)" }}
        >
          <span>{t("dashViewAllLibrary")}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {documents.length === 0 ? (
        <div
          className="rounded-xl border border-dashed px-5 py-10 text-center space-y-3"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--bg-primary)",
          }}
        >
          <BookOpen
            className="mx-auto h-8 w-8"
            style={{ color: "var(--text-muted)" }}
          />
          <div className="space-y-1">
            <p className="text-sm font-semibold">{t("dashEmptyLibraryTitle")}</p>
            <p
              className="text-xs max-w-md mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("dashEmptyLibraryDesc")}
            </p>
          </div>
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t("dashEmptyLibraryCta")}</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {documents.map((doc) => (
            <Link
              key={doc.id}
              href={`/reader/${doc.id}`}
              className="group flex flex-col justify-between gap-3 rounded-xl border p-4 transition-all hover:shadow-xs"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {doc.fileType}
                    </span>
                    {doc.folder && (
                      <span
                        className="truncate text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {doc.folder}
                      </span>
                    )}
                  </div>
                  <span
                    className="text-[11px] shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatRelativeDate(doc.lastOpenedAt, locale)}
                  </span>
                </div>

                <h3 className="text-sm font-semibold leading-snug line-clamp-2 group-hover:underline">
                  {doc.title}
                </h3>
                {doc.author && (
                  <p
                    className="text-xs truncate"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {doc.author}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div
                  className="h-1.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--bg-secondary)" }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${doc.readingProgress}%`,
                      backgroundColor: "var(--accent)",
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div
                    className="flex items-center gap-2 tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>
                      {t("dashUnitShort")} {doc.currentUnit}/{doc.totalUnits} (
                      {doc.readingProgress}%)
                    </span>
                    {doc.dueFlashcards > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 font-medium"
                        style={{ color: "var(--accent)" }}
                      >
                        <Layers className="h-3 w-3" />
                        {doc.dueFlashcards} {t("dashDueShort")}
                      </span>
                    )}
                  </div>
                  <span
                    className="font-semibold shrink-0 inline-flex items-center gap-0.5"
                    style={{ color: "var(--accent)" }}
                  >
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
