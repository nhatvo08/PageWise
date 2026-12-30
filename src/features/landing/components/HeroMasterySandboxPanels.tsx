"use client";

import { useState } from "react";
import { AlertTriangle, Brain, FlaskConical, Scale, ShieldCheck, TerminalSquare } from "lucide-react";
import type { Locale } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";

type MasterySubTab = "learner" | "epistemic" | "lab";
type SandboxMode = "python" | "web" | "sql";

export function MasteryPillarsPanel({ locale }: { locale: Locale }) {
  const isVi = locale === "vi";
  const [sub, setSub] = useState<MasterySubTab>("learner");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSub("learner")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium cursor-pointer",
              sub === "learner"
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary"
            )}
          >
            <Brain className="h-3.5 w-3.5" />
            <span>{isVi ? "Mô hình Người học & P(know)" : "Learner Model & P(know)"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSub("epistemic")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium cursor-pointer",
              sub === "epistemic"
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary"
            )}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>{isVi ? "Tư duy Độc lập (Think-First)" : "Epistemic Partner"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSub("lab")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium cursor-pointer",
              sub === "lab"
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary"
            )}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>{isVi ? "Bloom 5–7 & N-of-1 Lab" : "Bloom 5–7 & N-of-1 Lab"}</span>
          </button>
        </div>

        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-text-muted">
          /mastery · 5 Pillars
        </span>
      </div>

      {sub === "learner" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-2.5 rounded-xl border border-border-subtle bg-bg-elevated p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-text-primary">
                {isVi ? "Graph-Bayesian Engine v2 · Trạng thái Khái niệm" : "Graph-Bayesian Engine v2 · Concept Status"}
              </span>
              <span className="shrink-0 rounded bg-accent-soft px-2 py-0.5 font-mono text-[10.5px] text-accent">
                learnerModelRegistry
              </span>
            </div>

            {[
              {
                name: isVi ? "Xác suất có điều kiện" : "Conditional Probability",
                pknow: 91,
                tier: isVi ? "Đã chứng thực" : "Verified",
                color: "bg-success",
              },
              {
                name: isVi ? "Tỷ lệ nền (Base Rate)" : "Base Rate Neglect",
                pknow: 44,
                tier: isVi ? "Lỗ hổng tiên quyết" : "Root-Cause Gap",
                color: "bg-danger",
              },
              {
                name: isVi ? "Suy luận Bayes liên tiếp" : "Sequential Bayes Updating",
                pknow: 58,
                tier: isVi ? "Bị chặn bởi tiền đề" : "Prereq Blocked",
                color: "bg-warning",
              },
            ].map((item) => (
              <div key={item.name} className="rounded-lg border border-border-subtle bg-bg-secondary/60 p-2.5">
                <div className="flex flex-col gap-0.5 text-[12px] sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <span className="font-medium text-text-primary">{item.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-text-secondary">
                    P(know) = {item.pknow}% · {item.tier}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-bg-primary">
                  <div className={cn("h-full rounded-full", item.color)} style={{ width: `${item.pknow}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-xl border border-border-subtle bg-bg-elevated p-4">
            <div className="rounded-lg border border-danger/30 bg-danger-soft/50 p-3">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-danger">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{isVi ? "Cảnh báo Ảo giác Thông thạo" : "Illusion of Competence Alert"}</span>
              </div>
              <p className="mt-1 text-[12px] text-text-secondary">
                {isVi
                  ? "Bạn chấm tự tin 3/3 nhưng vẫn nhầm P(E|H) thành P(H|E) ở 2 câu không gợi ý."
                  : "Confidence was rated 3/3, yet P(E|H) was swapped with P(H|E) on 2 unassisted prompts."}
              </p>
            </div>

            <div className="rounded-lg border border-border-subtle bg-bg-secondary/70 p-3 text-[12px]">
              <div className="font-mono text-[10.5px] uppercase text-accent">
                {isVi ? "Khái niệm Xuyên khóa học" : "Cross-Course Canonical Link"}
              </div>
              <p className="mt-1 text-text-secondary">
                {isVi
                  ? "Liên kết tự động giữa Xác suất (2025) ↔ Học máy (2026) · 0 token."
                  : "Auto-linked across Probability (2025) ↔ Machine Learning (2026) · 0 tokens."}
              </p>
            </div>
          </div>
        </div>
      )}

      {sub === "epistemic" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-xl border border-border-subtle bg-bg-elevated p-4">
            <div className="font-mono text-[10.5px] uppercase text-accent">
              {isVi ? "Phác thảo của bạn (Think-First)" : "Your Think-First Draft"}
            </div>
            <p className="mt-2 rounded-lg border border-border-subtle bg-bg-secondary/70 p-3 text-[12.5px] leading-relaxed text-text-primary">
              {isVi
                ? "“Mình cho rằng dùng FSRS giúp nhớ lâu hơn mọi cách ôn khác, nên chỉ cần tạo thật nhiều thẻ từ sách là đủ điểm cao.”"
                : "“I believe FSRS outperforms every review method, so generating lots of flashcards from books is enough for high exam scores.”"}
            </p>
            <div className="mt-3 flex items-center justify-between rounded-lg bg-success-soft/60 px-3 py-2 text-[11.5px] text-success">
              <span>{isVi ? "Chỉ số Tự chủ Tư duy (14d)" : "Cognitive Independence (14d)"}</span>
              <strong className="font-mono">82% Think-First</strong>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2 rounded-xl border border-border-subtle bg-bg-elevated p-4 text-[12px]">
            <div className="flex items-center justify-between">
              <strong className="text-text-primary">/critique + /contradictions</strong>
              <span className="font-mono text-[10.5px] text-text-muted">Epistemic Separation</span>
            </div>
            <div className="rounded-lg border border-success/30 bg-success-soft/45 p-2.5 text-text-secondary">
              <strong className="mr-1.5 font-mono text-[10.5px] text-success">[Fact]</strong>
              {isVi
                ? "FSRS tối ưu khoảng cách ôn tập tốt hơn lịch cố định trên dữ liệu lặp lại ngắt quãng."
                : "FSRS optimizes spacing intervals better than fixed schedules on recall logs."}
            </div>
            <div className="rounded-lg border border-warning/35 bg-warning-soft p-2.5 text-text-secondary">
              <strong className="mr-1.5 font-mono text-[10.5px] text-warning">[Speculation]</strong>
              {isVi
                ? "“Chỉ cần tạo nhiều thẻ là đủ điểm cao” bỏ qua bài tập chuyển giao & Bloom bậc 5–7."
                : "“Just creating lots of cards guarantees high scores” ignores transfer tasks and Bloom 5–7."}
            </div>
            <div className="rounded-lg border border-accent/35 bg-accent-soft/60 p-2.5 text-text-secondary">
              <strong className="mr-1.5 font-mono text-[10.5px] text-accent">[Memory Conflict]</strong>
              {isVi
                ? "Mâu thuẫn với quan điểm bạn lưu ngày 14/12 trong Bộ nhớ Cá nhân — bấm 1 chạm để ghi Claim Revision."
                : "Conflicts with your Dec 14 claim in Personal Memory — 1 click to record a Claim Revision."}
            </div>
          </div>
        </div>
      )}

      {sub === "lab" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-xl border border-border-subtle bg-bg-elevated p-4">
            <div className="text-[12.5px] font-semibold text-text-primary">
              {isVi ? "Thang Năng lực 7 Bậc (Bloom v2)" : "7-Stage Bloom Mastery Ladder"}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center font-mono text-[10.5px] sm:grid-cols-7 sm:text-[10px]">
              {(isVi
                ? ["1.Tiếp", "2.Hiểu", "3.Nhớ", "4.Dụng", "5.Tích", "6.Giá", "7.Tạo"]
                : ["1.Exp", "2.Und", "3.Rem", "4.App", "5.Ana", "6.Eva", "7.Cre"]
              ).map((lbl, idx) => (
                <div
                  key={lbl}
                  className={cn(
                    "rounded-lg border px-1 py-2.5 font-semibold",
                    idx < 5
                      ? "border-accent/45 bg-accent-soft text-accent"
                      : "border-border-strong/75 bg-bg-secondary text-text-secondary"
                  )}
                >
                  {lbl}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-text-secondary">
              {isVi
                ? "Tự chấm Rubric siêu nhận thức (0–2) trước khi AI phản biện, rồi lưu luận điểm cốt lõi vào Bộ nhớ Trí tuệ Cá nhân."
                : "Complete metacognitive self-rubric scoring (0–2) before AI critique, then promote your core thesis to Personal Memory."}
            </p>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-border-subtle bg-bg-elevated p-4">
            <div className="text-[12.5px] font-semibold text-text-primary">
              {isVi ? "Hiệu quả Thực nghiệm (N-of-1 Method Lift)" : "Empirical Method Attribution (N-of-1)"}
            </div>
            <div className="mt-2.5 overflow-x-auto">
              <div className="min-w-[240px] space-y-1.5 font-mono text-[11.5px]">
                <div className="grid grid-cols-4 gap-2 border-b border-border-subtle pb-1 text-text-muted">
                  <span>{isVi ? "Phương pháp" : "Method"}</span>
                  <span>n</span>
                  <span>≥7d</span>
                  <span>Lift</span>
                </div>
                <div className="grid grid-cols-4 gap-2 py-1 text-text-primary">
                  <span>Feynman</span>
                  <span>14</span>
                  <span>89%</span>
                  <span className="text-success">+14.2%</span>
                </div>
                <div className="grid grid-cols-4 gap-2 py-1 text-text-primary">
                  <span>FSRS Cloze</span>
                  <span>38</span>
                  <span>84%</span>
                  <span className="text-accent">+8.6%</span>
                </div>
                <div className="grid grid-cols-4 gap-2 py-1 text-text-secondary">
                  <span>Re-read</span>
                  <span>11</span>
                  <span>61%</span>
                  <span className="text-danger">-9.4%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SandboxIdePanel({ locale }: { locale: Locale }) {
  const isVi = locale === "vi";
  const [mode, setMode] = useState<SandboxMode>("python");
  const [strictOffline, setStrictOffline] = useState(true);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "python", label: "Python (Pyodide / Local)" },
              { id: "web", label: "React / HTML Live Preview" },
              { id: "sql", label: "SQL on CSV / XLSX" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium cursor-pointer",
                mode === item.id
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary"
              )}
            >
              <TerminalSquare className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setStrictOffline((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10.5px] cursor-pointer",
            strictOffline
              ? "border-success/40 bg-success-soft text-success"
              : "border-border-subtle bg-bg-secondary text-text-muted"
          )}
        >
          <ShieldCheck className="h-3 w-3" />
          <span>Strict Offline: {strictOffline ? "ON" : "OFF"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <pre className="lg:col-span-6 min-w-0 max-w-full overflow-x-auto rounded-xl border border-border-subtle bg-bg-elevated p-4 font-mono text-[11.5px] leading-relaxed text-text-primary">
          {mode === "python"
            ? `import numpy as np\nimport matplotlib.pyplot as plt\n\nprior = 0.0001\nsens, spec = 0.99, 0.99\npost = (sens*prior) / (sens*prior + (1-spec)*(1-prior))\nprint(f"Posterior P(Disease|+) = {post:.2%}")\nplt.bar(["False +", "True +"], [99.9, 0.99])`
            : mode === "web"
              ? `export default function BayesWidget() {\n  const [prior, setPrior] = useState(0.01);\n  const posterior = (0.99 * prior) / (0.99 * prior + 0.01 * (1 - prior));\n  return <Card title="Interactive Bayes">{(posterior * 100).toFixed(1)}%</Card>;\n}`
              : `SELECT method_tag,\n       COUNT(*) AS samples,\n       ROUND(AVG(score_7d), 1) AS retention_7d\nFROM study_events_csv\nGROUP BY method_tag\nORDER BY retention_7d DESC;`}
        </pre>

        <div className="lg:col-span-6 flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-elevated p-4">
          <div className="flex items-center justify-between font-mono text-[10.5px] text-text-muted">
            <span>{mode === "python" ? "Charts + Console" : mode === "web" ? "Live Preview" : "SQL Result (3 rows)"}</span>
            <span className="text-success">Snapshot v2 · Export .zip</span>
          </div>

          {mode === "python" && (
            <div className="my-3 space-y-2.5">
              <div className="rounded-lg bg-bg-secondary/80 px-3 py-2 font-mono text-[11.5px] text-success">
                &gt; Posterior P(Disease|+) = 0.98%
              </div>
              <div className="rounded-lg border border-border-subtle bg-bg-secondary/50 p-3">
                <div className="text-[11px] font-mono text-text-muted">matplotlib auto-capture</div>
                <div className="mt-2 flex h-20 items-end gap-4">
                  <div className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full rounded-t bg-danger/70 h-12" />
                    <span className="font-mono text-[10px] text-text-muted">False + (99)</span>
                  </div>
                  <div className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full rounded-t bg-accent h-2" />
                    <span className="font-mono text-[10px] text-text-muted">True + (1)</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === "web" && (
            <div className="my-3 rounded-xl border border-accent/35 bg-accent-soft/45 p-4 text-center">
              <div className="font-mono text-[10.5px] text-accent">LIVE TSX SANDBOX PREVIEW</div>
              <div className="mt-1 text-2xl font-semibold text-text-primary">50.0%</div>
              <div className="mt-1 text-[11.5px] text-text-secondary">
                {isVi ? "Cập nhật trực tiếp không cần rời khỏi khung AI Chat" : "Hot-rendered right inside AI Chat without external servers"}
              </div>
            </div>
          )}

          {mode === "sql" && (
            <div className="my-3 overflow-x-auto">
              <div className="min-w-[230px] space-y-1.5 font-mono text-[11.5px]">
                <div className="grid grid-cols-3 gap-2 border-b border-border-subtle pb-1 text-text-muted">
                  <span>method_tag</span>
                  <span>samples</span>
                  <span>retention_7d</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-text-primary">
                  <span>feynman</span>
                  <span>14</span>
                  <span className="text-success">89.2%</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-text-primary">
                  <span>fsrs_cloze</span>
                  <span>38</span>
                  <span className="text-accent">84.1%</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-text-secondary">
                  <span>reread</span>
                  <span>11</span>
                  <span>61.0%</span>
                </div>
              </div>
            </div>
          )}

          <p className="text-[11px] text-text-muted">
            {isVi
              ? "Hỗ trợ IDE & Notebook, gửi lỗi cho AI tự sửa và chạy cô lập với Snapshot khôi phục."
              : "Supports IDE & Notebook modes, 1-click AI error fix, and isolated Snapshot rollback."}
          </p>
        </div>
      </div>
    </div>
  );
}
