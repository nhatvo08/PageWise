"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Highlighter,
  Layers,
  Presentation,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatRelativeDate } from "@/lib/utils";
import type { LibraryDoc } from "../types";

const FILE_BADGE: Record<string, { label: string; color: string }> = {
  pdf: { label: "PDF", color: "#c43c35" },
  md: { label: "MD", color: "#2c5f4b" },
  txt: { label: "TXT", color: "#5c5952" },
  docx: { label: "DOCX", color: "#2563eb" },
  epub: { label: "EPUB", color: "#7c3aed" },
  html: { label: "WEB", color: "#d97706" },
  pptx: { label: "PPTX", color: "#ea580c" },
};

interface DocumentCardProps {
  doc: LibraryDoc;
  onDelete: (id: string, e: React.MouseEvent) => void;
}

export function DocumentCard({ doc, onDelete }: DocumentCardProps) {
  const { t, locale } = useApp();
  const badge = FILE_BADGE[doc.fileType] || {
    label: doc.fileType.toUpperCase(),
    color: "#5c5952",
  };
  const Icon =
    doc.fileType === "pptx"
      ? Presentation
      : doc.fileType === "md"
        ? FileCode2
        : doc.fileType === "docx"
          ? FileSpreadsheet
          : FileText;

  return (
    <Link
      href={`/reader/${doc.id}`}
      className="group rounded-xl border p-4 flex flex-col justify-between gap-4 transition-all hover:shadow-sm"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
              style={{ backgroundColor: badge.color }}
            >
              <Icon className="h-3 w-3" />
              {badge.label}
            </span>
            {doc.folder && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-secondary)",
                }}
              >
                <FolderOpen className="h-3 w-3" />
                {doc.folder}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => onDelete(doc.id, e)}
            className="opacity-0 group-hover:opacity-100 rounded-md p-1 transition-opacity cursor-pointer"
            style={{ color: "var(--danger)" }}
            title={t("deleteDoc")}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div>
          <h3 className="font-semibold text-[15px] leading-snug line-clamp-2 group-hover:underline">
            {doc.title}
          </h3>
          {doc.author && (
            <p
              className="mt-0.5 text-xs truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              {doc.author}
            </p>
          )}
        </div>

        {doc.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {doc.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <div
        className="space-y-2 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>
            {doc.currentUnit}/{doc.totalUnits} (
            {Math.round(doc.readingProgress)}%)
          </span>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <Highlighter className="h-3 w-3" />
              {doc.highlightCount}
            </span>
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3 w-3" />
              {doc.flashcardCount}
            </span>
          </div>
        </div>

        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.max(4, doc.readingProgress)}%`,
              backgroundColor: "var(--accent)",
            }}
          />
        </div>

        <div
          className="flex items-center justify-between text-[11px]"
          style={{ color: "var(--text-muted)" }}
        >
          <span>{formatRelativeDate(doc.lastOpenedAt, locale)}</span>
          <span
            className="inline-flex items-center gap-1 font-medium"
            style={{ color: "var(--accent)" }}
          >
            {t("continueReading")}
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}
