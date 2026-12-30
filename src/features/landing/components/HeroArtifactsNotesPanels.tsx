"use client";

import { useState } from "react";
import { CheckCircle2, FileSpreadsheet, FileText, Presentation, Search } from "lucide-react";
import type { Locale } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";

type ArtifactKind = "xlsx" | "docx" | "pptx";
type CanvasFilter = "all" | "ai" | "task" | "link";

export function ArtifactStudioPanel({ locale }: { locale: Locale }) {
  const isVi = locale === "vi";
  const [kind, setKind] = useState<ArtifactKind>("xlsx");

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Sidebar switcher */}
      <div className="lg:col-span-4 space-y-2">
        <div className="flex items-center justify-between px-1 font-mono text-[11px] text-text-muted">
          <span>/artifact · /export</span>
          <span className="text-accent">v3 · Diff</span>
        </div>

        {[
          {
            id: "xlsx" as const,
            icon: FileSpreadsheet,
            type: "XLSX · SPREADSHEET",
            name: isVi ? "Theo dõi giờ học Q4.xlsx" : "Q4 Study Tracker.xlsx",
          },
          {
            id: "docx" as const,
            icon: FileText,
            type: "DOCX · DOCUMENT",
            name: isVi ? "Báo cáo Suy luận Bayes.docx" : "Bayesian Analysis Brief.docx",
          },
          {
            id: "pptx" as const,
            icon: Presentation,
            type: "PPTX · SLIDE DECK",
            name: isVi ? "Bài giảng Base Rate.pptx" : "Base Rate Lecture.pptx",
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = kind === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer",
                active
                  ? "border-accent bg-accent-soft/75 shadow-xs"
                  : "border-border-subtle bg-bg-elevated hover:bg-bg-hover/60"
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-accent" : "text-text-muted")} />
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-text-muted">{item.type}</div>
                <div className="truncate text-[12.5px] font-semibold text-text-primary">{item.name}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Office Ribbon + Live Stage */}
      <div className="lg:col-span-8 flex flex-col rounded-xl border border-border-subtle bg-bg-elevated overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-bg-secondary/75 px-3.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-text-secondary">
            <span className="rounded bg-bg-elevated px-2 py-0.5 border border-border-subtle">Ribbon</span>
            <span className="rounded bg-bg-elevated px-2 py-0.5 border border-border-subtle">
              {kind === "xlsx" ? "=SUM(B2:B4)" : kind === "docx" ? "A4 · Comments" : "Multi-Layer"}
            </span>
            <span className="rounded bg-bg-elevated px-2 py-0.5 border border-border-subtle">Diff v2→v3</span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-success">
            <CheckCircle2 className="h-3 w-3" />
            Office QA: Passed
          </span>
        </div>

        <div className="flex-1 p-4">
          {kind === "xlsx" && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]">
                <thead>
                  <tr className="border-b border-border-subtle text-left text-text-muted">
                    <th className="whitespace-nowrap py-1.5 pr-4">{isVi ? "Chủ đề" : "Topic"}</th>
                    <th className="whitespace-nowrap py-1.5 pr-4">{isVi ? "Giờ học" : "Hours"}</th>
                    <th className="whitespace-nowrap py-1.5 pr-4">{isVi ? "Nhớ 7d" : "7d Recall"}</th>
                    <th className="whitespace-nowrap py-1.5">{isVi ? "Công thức" : "Formula"}</th>
                  </tr>
                </thead>
                <tbody className="text-text-primary">
                  <tr className="border-b border-border-subtle/60">
                    <td className="whitespace-nowrap py-2 pr-4">Bayes &amp; Prior</td>
                    <td className="whitespace-nowrap py-2 pr-4">4.5</td>
                    <td className="whitespace-nowrap py-2 pr-4 text-success">92%</td>
                    <td className="whitespace-nowrap py-2 text-text-muted">IF(C2&gt;0.85,&quot;Pass&quot;)</td>
                  </tr>
                  <tr className="border-b border-border-subtle/60">
                    <td className="whitespace-nowrap py-2 pr-4">Hybrid RAG</td>
                    <td className="whitespace-nowrap py-2 pr-4">3.0</td>
                    <td className="whitespace-nowrap py-2 pr-4 text-accent">88%</td>
                    <td className="whitespace-nowrap py-2 text-text-muted">VLOOKUP(A3,Ref,2)</td>
                  </tr>
                  <tr className="font-semibold">
                    <td className="whitespace-nowrap py-2 pr-4">{isVi ? "Tổng cộng" : "Total"}</td>
                    <td className="whitespace-nowrap py-2 pr-4 text-accent">7.5</td>
                    <td className="whitespace-nowrap py-2 pr-4 text-success">90%</td>
                    <td className="whitespace-nowrap py-2 text-accent">=SUM(B2:B3)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {kind === "docx" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-8 rounded-lg border border-border-subtle bg-bg-secondary/50 p-3.5">
                <div className="font-mono text-[10px] text-text-muted">PAGE 1 / 4 · A4</div>
                <h4 className="mt-1 text-[14px] font-semibold text-text-primary" style={{ fontFamily: "var(--font-serif)" }}>
                  {isVi ? "Tổng hợp thực nghiệm Suy luận Bayes" : "Empirical Summary: Bayesian Reasoning"}
                </h4>
                <p className="mt-2 text-[12px] leading-relaxed text-text-secondary">
                  {isVi
                    ? "Báo cáo tổng hợp 3 nguồn tài liệu trong môn Xác suất, tự động đánh số trang, đầu/chân trang và kiểm tra lỗi tràn lề bằng Office QA trước khi xuất .docx."
                    : "Synthesizes 3 course sources with automatic pagination, headers/footers, and Office QA overflow checks before clean .docx export."}
                </p>
              </div>
              <div className="sm:col-span-4 rounded-lg border border-accent/30 bg-accent-soft/45 p-3 text-[11.5px]">
                <div className="font-mono text-[10px] text-accent">{isVi ? "Bình luận lề" : "Margin Comment"}</div>
                <p className="mt-1 text-text-secondary">
                  {isVi ? "Đã đối chiếu lại bảng 2×2 với [[unit:14]]." : "Verified 2×2 table against [[unit:14]]."}
                </p>
              </div>
            </div>
          )}

          {kind === "pptx" && (
            <div className="rounded-xl border border-border-strong/70 bg-bg-secondary/65 p-4">
              <div className="flex items-center justify-between font-mono text-[10px] text-text-muted">
                <span>SLIDE 03 / 12 · 16:9</span>
                <span className="text-accent">{isVi ? "Hiệu ứng: Đẩy · Ghi chú diễn giả" : "Transition: Push · Speaker Notes"}</span>
              </div>
              <h4 className="mt-2 text-[16px] font-semibold text-text-primary">
                {isVi ? "Vì sao 99% chính xác vẫn có thể báo nhầm?" : "Why Can 99% Accuracy Still Mislead?"}
              </h4>
              <div className="mt-3 grid grid-cols-1 gap-2.5 text-[11.5px] sm:grid-cols-2">
                <div className="rounded-lg border border-border-subtle bg-bg-elevated p-2.5">
                  <div className="font-mono text-[10px] text-danger">BASE RATE = 0.01%</div>
                  <div className="mt-1 text-text-secondary">100 False Positives vs 1 True Positive</div>
                </div>
                <div className="rounded-lg border border-border-subtle bg-bg-elevated p-2.5">
                  <div className="font-mono text-[10px] text-success">TAKEAWAY</div>
                  <div className="mt-1 text-text-secondary">
                    {isVi ? "Luôn nhân độ hợp lý với tỷ lệ nền." : "Always weight likelihood by prior base rate."}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotesCanvasPanel({ locale }: { locale: Locale }) {
  const isVi = locale === "vi";
  const [filter, setFilter] = useState<CanvasFilter>("all");

  const queryMap: Record<CanvasFilter, string> = {
    all: "FTS5: all notes & block links",
    ai: "tag:#ai -tag:archive",
    task: 'task:open path:"Xác suất"',
    link: 'link:"Bayes" is:linked',
  };

  const nodes = [
    {
      id: "n1",
      tags: ["all", "ai", "link"] as CanvasFilter[],
      meta: "#ai · ^bayes-core",
      badge: ".canvas",
      title: isVi ? "Định lý Bayes & Trực giác" : "Bayes' Theorem & Intuition",
      desc: isVi
        ? "Liên kết tới [[Xác suất tiên nghiệm#^base-rate]] và nhúng công thức KaTeX từ chương 4."
        : "Links to [[Prior Probability#^base-rate]] and transcludes KaTeX equations from Ch. 4.",
    },
    {
      id: "n2",
      tags: ["all", "task", "link"] as CanvasFilter[],
      meta: "task:open · [[Bayes]]",
      badge: "Feynman",
      title: isVi ? "Kiểm tra hiểu bài — Base Rate" : "Feynman Check — Base Rate",
      desc: isVi
        ? "[ ] Tự diễn giải lại ví dụ y tế bằng cây tần suất tự nhiên trước phiên /study."
        : "[ ] Re-explain the medical test using a natural frequency tree before /study.",
    },
    {
      id: "n3",
      tags: ["all", "ai", "task"] as CanvasFilter[],
      meta: "#ai · .drawio",
      badge: "pwkb-v1",
      title: isVi ? "Kiến trúc Hybrid RAG cục bộ" : "Local Hybrid RAG Pipeline",
      desc: isVi
        ? "[ ] Đối chiếu Reciprocal Rank Fusion giữa FTS5 tiếng Việt và sqlite-vec embeddings."
        : "[ ] Benchmark Reciprocal Rank Fusion across FTS5 full-text and sqlite-vec vectors.",
    },
  ];

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11.5px] text-accent">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{queryMap[filter]}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "all", label: "All" },
              { id: "ai", label: "tag:#ai" },
              { id: "task", label: "task:open" },
              { id: "link", label: 'link:"Bayes"' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={cn(
                "rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors cursor-pointer",
                filter === chip.id
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border-subtle bg-bg-secondary text-text-muted hover:text-text-primary"
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {nodes.map((node) => {
          const match = node.tags.includes(filter);
          return (
            <div
              key={node.id}
              className={cn(
                "rounded-xl border p-4 transition-all",
                match
                  ? "border-accent/55 bg-bg-elevated shadow-xs"
                  : "border-border-subtle/50 bg-bg-secondary/40 opacity-35"
              )}
            >
              <div className="flex items-center justify-between font-mono text-[10.5px]">
                <span className="text-accent">{node.meta}</span>
                <span className="rounded bg-bg-secondary px-1.5 py-0.5 text-text-muted">{node.badge}</span>
              </div>
              <h4 className="mt-2.5 text-[13.5px] font-semibold text-text-primary">{node.title}</h4>
              <p className="mt-1.5 text-[12px] leading-relaxed text-text-secondary">{node.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
