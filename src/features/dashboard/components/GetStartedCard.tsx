"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DashboardKpis } from "../schemas";

interface GetStartedCardProps {
  kpis: DashboardKpis;
  hasNotes: boolean;
}

const DISMISS_KEY = "pw_dash_get_started_dismissed";

export function GetStartedCard({ kpis, hasNotes }: GetStartedCardProps) {
  const { locale } = useApp();
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  const steps = [
    {
      id: "ai",
      done: kpis.hasAiProvider,
      title: locale === "vi" ? "Kết nối AI Provider" : "Connect an AI provider",
      desc:
        locale === "vi"
          ? "Cấu hình khóa API để mở khóa trò chuyện, tóm tắt và tạo thẻ nhớ AI."
          : "Add an API key to unlock AI chat, summaries, and smart flashcards.",
      cta: locale === "vi" ? "Cấu hình AI" : "Configure AI",
      href: "/settings",
    },
    {
      id: "doc",
      done: kpis.totalDocuments > 0,
      title: locale === "vi" ? "Tải lên tài liệu đầu tiên" : "Upload your first document",
      desc:
        locale === "vi"
          ? "Hỗ trợ PDF, EPUB, Markdown, Word, HTML và PowerPoint."
          : "Import PDF, EPUB, Markdown, Word, HTML, or PowerPoint files.",
      cta: locale === "vi" ? "Tải tài liệu" : "Upload document",
      href: "/library?upload=1",
    },
    {
      id: "study",
      done: kpis.totalFlashcards > 0 || hasNotes,
      title:
        locale === "vi"
          ? "Tạo ghi chú hoặc thẻ nhớ"
          : "Create a note or flashcard",
      desc:
        locale === "vi"
          ? "Xây dựng kho tri thức và lịch ôn tập FSRS của riêng bạn."
          : "Build your personal knowledge vault and spaced repetition queue.",
      cta: locale === "vi" ? "Mở Notes" : "Open Notes",
      href: "/notes?new=1",
    },
  ];

  const allDone = steps.every((s) => s.done);
  if (dismissed || allDone) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight text-text-primary">
            {locale === "vi" ? "Bắt đầu nhanh" : "Get started"}
          </h2>
          <p className="mt-1 text-[13px] text-text-secondary">
            {locale === "vi"
              ? "Hoàn thành các bước sau để thiết lập không gian học tập PageWise."
              : "Complete these steps to set up your personal PageWise workspace."}
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss"
          className="flex h-7 w-7 items-center justify-center rounded-md text-text-muted hover:bg-bg-hover hover:text-text-primary transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-6 space-y-5">
        {steps.map((step) => (
          <div
            key={step.id}
            className="flex items-start justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 min-w-0">
              {step.done ? (
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                  <Check className="h-3 w-3 stroke-[2.5]" />
                </span>
              ) : (
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-bg-hover">
                  <span className="h-1.5 w-1.5 rounded-full bg-text-secondary" />
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[13.5px] font-medium text-text-primary leading-snug">
                  {step.title}
                </p>
                <p className="mt-0.5 text-[12.5px] text-text-secondary leading-relaxed">
                  {step.desc}
                </p>
              </div>
            </div>

            {!step.done && (
              <Link
                href={step.href}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-accent hover:text-accent-hover transition-colors"
              >
                <span>{step.cta}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
