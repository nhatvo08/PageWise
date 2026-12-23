"use client";

import { useState } from "react";
import { Check, GitBranch, RotateCw, Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface PanelProps {
  isVi: boolean;
}

export function NotesPreviewPanel({ isVi }: PanelProps) {
  const [selectedNode, setSelectedNode] = useState<"bayes" | "rag" | "fsrs">("bayes");

  return (
    <div className="p-5 sm:p-7 text-left">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-xl border border-border-strong bg-bg-elevated px-3.5 py-2 font-mono text-[12px]">
          <Search className="h-3.5 w-3.5 text-accent shrink-0" />
          <span className="text-text-primary">
            tag:#ai task:open link:&quot;{isVi ? "Đồ thị" : "Graph"}&quot;
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11.5px] font-medium text-text-secondary">
          <span className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5">
            <GitBranch className="h-3.5 w-3.5 text-accent" />
            Canvas · .drawio
          </span>
        </div>
      </div>

      <div className="pw-diagram-stage relative rounded-2xl border border-border-subtle p-5 sm:p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 relative z-10">
          {[
            {
              id: "bayes" as const,
              title: isVi ? "Suy luận Bayes" : "Bayesian Inference",
              block: "^bayes-prior",
              tag: "#probability",
              body: isVi
                ? "Liên kết tới [[Mô hình RAG]] và [[Định lý giới hạn]]."
                : "Links to [[Hybrid RAG]] and [[Calibration]].",
            },
            {
              id: "rag" as const,
              title: isVi ? "Truy xuất Hybrid RAG" : "Hybrid RAG Pipeline",
              block: "^fts5-vec",
              tag: "#ai/rag",
              body: isVi
                ? "Kết hợp BM25 FTS5 + sqlite-vec rerank cho độ chính xác trích dẫn."
                : "Blends SQLite FTS5 BM25 + sqlite-vec reranking for exact citations.",
            },
            {
              id: "fsrs" as const,
              title: isVi ? "Đường cong quên FSRS" : "FSRS Memory Decay",
              block: "^stability-r",
              tag: "#learning",
              body: isVi
                ? "Nhúng ![[Suy luận Bayes#^bayes-prior]] vào bộ thẻ ôn tập."
                : "Embeds ![[Bayesian Inference#^bayes-prior]] into study decks.",
            },
          ].map((node) => {
            const isSelected = selectedNode === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelectedNode(node.id)}
                className={cn(
                  "rounded-xl border p-4 text-left transition-all cursor-pointer bg-bg-elevated",
                  isSelected
                    ? "border-accent ring-2 ring-accent/25 shadow-lg -translate-y-0.5"
                    : "border-border-subtle hover:border-border-strong"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-accent">
                    {node.tag}
                  </span>
                  <span className="font-mono text-[10px] text-text-muted">{node.block}</span>
                </div>
                <div className="mt-2.5 text-[14px] font-semibold text-text-primary">
                  {node.title}
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-text-secondary">
                  {node.body}
                </p>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex items-center justify-between text-[11px] font-mono text-text-muted">
          <span>
            {isVi
              ? "Nhấp vào thẻ để kiểm tra liên kết · Hỗ trợ tới 2.000 nút / trang Canvas"
              : "Click any card to inspect links · Supports up to 2,000 nodes per Canvas"}
          </span>
          <span className="text-accent">[[wikilink]] · ^block-ref</span>
        </div>
      </div>
    </div>
  );
}

export function FsrsPreviewPanel({ isVi }: PanelProps) {
  const [cardFlipped, setCardFlipped] = useState(false);
  const [cardRating, setCardRating] = useState<string | null>(null);

  return (
    <div className="p-5 sm:p-7 flex flex-col items-center justify-center">
      <div className="w-full max-w-xl">
        <div className="mb-3 flex items-center justify-between text-[11.5px] font-mono text-text-muted">
          <span>{isVi ? "Bộ thẻ: Xác suất & AI" : "Deck: Probability & AI"}</span>
          <span className="text-success">
            {isVi ? "Độ ổn định FSRS · 94%" : "FSRS Stability · 94%"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setCardFlipped((prev) => !prev);
            setCardRating(null);
          }}
          className="group w-full rounded-2xl border border-border-strong bg-bg-elevated p-6 sm:p-7 text-left shadow-md transition-all hover:border-accent/60 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-text-muted">
            <span>
              {cardFlipped
                ? isVi
                  ? "Mặt sau · Đáp án & Nguồn"
                  : "Back · Answer & Citation"
                : isVi
                  ? "Mặt trước · Nhấn để lật thẻ"
                  : "Front · Click to flip"}
            </span>
            <span className="inline-flex items-center gap-1 text-accent">
              <RotateCw className="h-3 w-3 transition-transform duration-300 group-hover:rotate-90" />
              {isVi ? "Lật thẻ" : "Flip"}
            </span>
          </div>

          {!cardFlipped ? (
            <div className="mt-4">
              <p
                className="text-lg sm:text-xl font-medium leading-snug text-text-primary"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {isVi
                  ? "Trong truy xuất tài liệu cục bộ của PageWise, vì sao cần kết hợp FTS5 (BM25) cùng sqlite-vec thay vì chỉ dùng một trong hai?"
                  : "In PageWise's local retrieval engine, why combine SQLite FTS5 (BM25) with sqlite-vec instead of using only one?"}
              </p>
              <p className="mt-3 text-[12px] text-text-muted">
                {isVi
                  ? "Gợi ý: Nghĩ về thuật ngữ chính xác vs. ngữ nghĩa tương đồng."
                  : "Hint: Think exact terminology vs. semantic similarity."}
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-[14px] leading-relaxed text-text-primary">
                {isVi
                  ? "FTS5 bắt chính xác thuật ngữ, ký hiệu toán học và tên riêng; trong khi sqlite-vec hiểu câu hỏi diễn đạt khác từ. Kết hợp cả hai (Hybrid RAG) mang lại độ phủ cao và trích dẫn chuẩn xác."
                  : "FTS5 nails exact terms, symbols, and proper nouns, while sqlite-vec captures paraphrased meaning. Blending both (Hybrid RAG) yields superior recall and grounded citations."}
              </p>
              <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent">
                [[unit:08 · Hybrid Retrieval Architecture]]
              </span>
            </div>
          )}
        </button>

        <div className="mt-4 grid grid-cols-4 gap-2">
          {[
            { id: "again", label: isVi ? "Lại" : "Again", time: "10m", tone: "text-danger" },
            { id: "hard", label: isVi ? "Khó" : "Hard", time: "1d", tone: "text-amber-400" },
            { id: "good", label: isVi ? "Tốt" : "Good", time: "4d", tone: "text-success" },
            { id: "easy", label: isVi ? "Dễ" : "Easy", time: "9d", tone: "text-accent" },
          ].map((btn) => {
            const picked = cardRating === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setCardFlipped(true);
                  setCardRating(btn.id);
                }}
                className={cn(
                  "rounded-xl border px-2 py-2 text-center transition-all cursor-pointer",
                  picked
                    ? "border-accent bg-accent-soft"
                    : "border-border-subtle bg-bg-elevated hover:border-border-strong"
                )}
              >
                <div className={cn("text-[12.5px] font-semibold", btn.tone)}>{btn.label}</div>
                <div className="mt-0.5 font-mono text-[10.5px] text-text-muted">
                  {picked ? (
                    <span className="inline-flex items-center gap-0.5 text-accent">
                      <Check className="h-3 w-3" /> {btn.time}
                    </span>
                  ) : (
                    btn.time
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
