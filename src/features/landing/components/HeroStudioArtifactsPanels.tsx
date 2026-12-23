"use client";

import { useState } from "react";
import {
  BookOpen,
  FileSpreadsheet,
  Highlighter,
  Layers,
  MessageSquareText,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface PanelProps {
  isVi: boolean;
}

export function StudioPreviewPanel({ isVi }: PanelProps) {
  const [tutorMode, setTutorMode] = useState<"socratic" | "standard" | "exam">("socratic");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border-subtle">
      {/* Left Reader Pane */}
      <div className="lg:col-span-7 p-5 sm:p-7 text-left">
        <div className="mb-4 flex items-center justify-between text-[11px] text-text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
            <BookOpen className="h-3.5 w-3.5 text-accent" />
            {isVi ? "Chương 4 · Suy luận Bayes" : "Chapter 4 · Bayesian Inference"}
          </span>
          <span className="font-mono">Unit 14 / 42 · PDF</span>
        </div>

        <h3
          className="text-xl sm:text-2xl font-semibold tracking-tight text-text-primary"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {isVi
            ? "4.2 Cập nhật niềm tin khi có bằng chứng mới"
            : "4.2 Updating Belief in Light of New Evidence"}
        </h3>

        <div
          className="mt-3.5 space-y-3 text-[14.5px] leading-[1.78] text-text-secondary"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          <p>
            {isVi ? (
              <>
                Thay vì xem xác suất như một tần suất cố định, cách tiếp cận Bayes xem nó là{" "}
                <mark className="pw-hl-yellow">mức độ tin cậy được liên tục hiệu chỉnh</mark> mỗi
                khi dữ liệu thực nghiệm mới xuất hiện.
              </>
            ) : (
              <>
                Rather than treating probability as a fixed long-run frequency, the Bayesian
                perspective frames it as{" "}
                <mark className="pw-hl-yellow">
                  a calibrated degree of belief updated continuously
                </mark>{" "}
                whenever new empirical evidence arrives.
              </>
            )}
          </p>

          <div className="my-3 rounded-xl border border-border-subtle bg-bg-secondary/80 px-4 py-3 text-center font-mono text-[13px] text-text-primary">
            P(H | E) = [ P(E | H) · P(H) ] / P(E)
          </div>

          <p className="relative">
            {isVi ? (
              <>
                Trong thực tế,{" "}
                <mark className="pw-hl-blue" data-has-note="true">
                  xác suất tiền nghiệm P(H) đóng vai trò neo tri thức
                </mark>{" "}
                giúp tránh nhiễu khi mẫu dữ liệu còn nhỏ.
              </>
            ) : (
              <>
                In practice,{" "}
                <mark className="pw-hl-blue" data-has-note="true">
                  the prior P(H) acts as a knowledge anchor
                </mark>{" "}
                that prevents overreacting when sample sizes are small.
              </>
            )}
          </p>
        </div>

        <div className="mt-4 inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-border-strong bg-bg-elevated px-2.5 py-1.5 shadow-md">
          <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-1 text-[11px] font-medium text-accent">
            <Sparkles className="h-3 w-3" />
            {isVi ? "Giải thích sâu" : "Explain deeply"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-text-secondary">
            <Highlighter className="h-3 w-3 text-amber-400" />
            {isVi ? "Lưu Highlight" : "Highlight"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-text-secondary">
            <Layers className="h-3 w-3 text-success" />
            {isVi ? "+ Thẻ FSRS" : "+ FSRS Card"}
          </span>
        </div>
      </div>

      {/* Right AI Tutor Pane */}
      <div className="lg:col-span-5 flex flex-col justify-between bg-bg-secondary/45 p-5 text-left">
        <div>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-subtle">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-text-primary">
              <MessageSquareText className="h-3.5 w-3.5 text-accent" />
              {isVi ? "Gia sư AI · Hybrid RAG" : "AI Tutor · Hybrid RAG"}
            </span>
            <div className="flex items-center gap-1">
              {(["socratic", "standard", "exam"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTutorMode(m)}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer",
                    tutorMode === m
                      ? "bg-accent text-accent-foreground"
                      : "bg-bg-elevated text-text-muted hover:text-text-primary"
                  )}
                >
                  {m === "socratic"
                    ? "Socratic"
                    : m === "standard"
                      ? isVi
                        ? "Chuẩn"
                        : "Standard"
                      : isVi
                        ? "Luyện thi"
                        : "Exam"}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3.5 ml-6 rounded-xl bg-accent-soft px-3.5 py-2.5 text-[12.5px] text-text-primary">
            {isVi
              ? "Vì sao xác suất tiền nghiệm P(H) lại quan trọng khi dữ liệu ít?"
              : "Why does the prior P(H) matter so much when data is scarce?"}
          </div>

          <div className="mt-3 rounded-xl border border-border-subtle bg-bg-elevated p-3.5 text-[12.5px] leading-relaxed text-text-secondary space-y-2.5">
            {tutorMode === "socratic" && (
              <p>
                {isVi
                  ? "Hãy tưởng tượng một xét nghiệm hiếm cho kết quả dương tính ngay lần đầu. Nếu bỏ qua tỷ lệ nền P(H), bạn nghĩ kết luận sẽ lệch về phía nào? Hãy đối chiếu với công thức ở đoạn vừa đọc:"
                  : "Imagine a rare diagnostic test coming back positive on the very first run. If you ignore the base rate P(H), which way would your conclusion skew? Compare with the highlighted passage:"}
              </p>
            )}
            {tutorMode === "standard" && (
              <p>
                {isVi
                  ? "Khi số mẫu nhỏ, khả năng P(E|H) dễ bị nhiễu ngẫu nhiên. P(H) đóng vai trò điều chuẩn (regularization), kéo ước lượng hậu nghiệm về gần kiến thức nền đáng tin cậy hơn."
                  : "With small samples, likelihood P(E|H) is noisy. P(H) serves as a regularizer, pulling the posterior toward realistic domain baselines until enough data accumulates."}
              </p>
            )}
            {tutorMode === "exam" && (
              <p>
                {isVi
                  ? "Câu hỏi trọng tâm: Nếu P(H) = 0.01 và độ đặc hiệu là 95%, hãy tính P(H|+) và giải thích nghịch lý tỷ lệ nền (Base Rate Fallacy)."
                  : "Exam drill: Given P(H) = 0.01 and 95% specificity, compute P(H|+) and explain why ignoring P(H) triggers the Base Rate Fallacy."}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 rounded-md border border-accent/35 bg-accent-soft px-2 py-0.5 font-mono text-[10.5px] font-medium text-accent">
                [[unit:14 · {isVi ? "Mục 4.2" : "Sec 4.2"}]]
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-bg-secondary px-2 py-0.5 font-mono text-[10.5px] text-text-muted">
                FTS5 + Vec · 98%
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-border-subtle bg-bg-primary px-3 py-2 text-[11.5px] text-text-muted">
          <span>
            {isVi
              ? "Gõ /quiz, /flashcard hoặc hỏi tiếp..."
              : "Type /quiz, /flashcard, or ask a follow-up..."}
          </span>
          <kbd className="rounded border border-border-subtle bg-bg-secondary px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl+Enter
          </kbd>
        </div>
      </div>
    </div>
  );
}

export function ArtifactsPreviewPanel({ isVi }: PanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border-subtle">
      <div className="lg:col-span-7 p-5 sm:p-6 text-left">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-success" />
            <span className="text-[13px] font-semibold text-text-primary">
              {isVi ? "Ke_hoach_On_thi.xlsx" : "Study_Tracker.xlsx"}
            </span>
            <span className="rounded-md bg-success-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-success">
              v3 · Live Formula
            </span>
          </div>
          <div className="flex items-center gap-1 font-mono text-[10.5px]">
            {["XLSX", "DOCX", "PPTX", "SVG"].map((ext, idx) => (
              <span
                key={ext}
                className={cn(
                  "rounded px-2 py-0.5 border",
                  idx === 0
                    ? "border-accent/40 bg-accent-soft text-accent"
                    : "border-border-subtle bg-bg-secondary text-text-muted"
                )}
              >
                {ext}
              </span>
            ))}
          </div>
        </div>

        <div className="mb-3 flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-secondary px-3 py-1.5 font-mono text-[11.5px]">
          <span className="text-accent font-semibold">fx</span>
          <span className="text-text-primary">=SUM(B2:B5)</span>
          <span className="ml-auto text-[10.5px] text-text-muted">Ctrl+S · Diff</span>
        </div>

        <div className="overflow-hidden rounded-xl border border-border-subtle bg-bg-elevated text-[12px]">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border-subtle bg-bg-secondary text-text-muted font-mono text-[11px]">
                <th className="px-3 py-2 text-left font-medium">
                  {isVi ? "Môn học" : "Subject"}
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  {isVi ? "Giờ đọc" : "Hours"}
                </th>
                <th className="px-3 py-2 text-right font-medium">Mastery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {[
                { name: isVi ? "Xác suất thống kê" : "Probability", h: "6.5", m: "92%" },
                { name: isVi ? "Hệ thống phân tán" : "Distributed Systems", h: "5.0", m: "86%" },
                { name: isVi ? "Học sâu & RAG" : "Deep Learning & RAG", h: "7.5", m: "95%" },
                { name: isVi ? "Giải thuật đồ thị" : "Graph Algorithms", h: "4.0", m: "78%" },
              ].map((row) => (
                <tr key={row.name}>
                  <td className="px-3 py-2 font-medium text-text-primary">{row.name}</td>
                  <td className="px-3 py-2 text-right font-mono text-text-secondary">{row.h}</td>
                  <td className="px-3 py-2 text-right font-mono text-success">{row.m}</td>
                </tr>
              ))}
              <tr className="bg-accent-soft/50 font-semibold">
                <td className="px-3 py-2 text-text-primary">
                  {isVi ? "Tổng tuần" : "Weekly Total"}
                </td>
                <td className="px-3 py-2 text-right font-mono text-accent">23.0h</td>
                <td className="px-3 py-2 text-right font-mono text-accent">87.8%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg:col-span-5 flex flex-col justify-between bg-bg-secondary/45 p-5 text-left">
        <div>
          <div className="text-[12px] font-semibold text-text-primary mb-3">
            {isVi ? "Biểu đồ tiến độ trực tiếp" : "Live Synced Chart"}
          </div>
          <div className="rounded-xl border border-border-subtle bg-bg-elevated p-4 space-y-3">
            {[
              { label: "Prob", pct: 92 },
              { label: "Dist", pct: 86 },
              { label: "RAG", pct: 95 },
              { label: "Graph", pct: 78 },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-text-secondary">{bar.label}</span>
                  <span className="text-text-primary">{bar.pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-bg-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-500"
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-4 text-[12px] leading-relaxed text-text-muted">
          {isVi
            ? "Gõ /artifact hoặc /export ngay trong chat để sinh, sửa trực tiếp theo phiên bản và tải tệp Office hoàn chỉnh."
            : "Use /artifact or /export directly in chat to generate, version-diff, and download real Office files."}
        </p>
      </div>
    </div>
  );
}
