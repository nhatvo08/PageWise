"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { extractConceptsApi, recordEvidenceApi } from "@/features/concepts";

interface UnitEndMicroCheckProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel: string;
  onAskTutorDirect: (prompt: string, unitIndex: number) => void;
}

export function UnitEndMicroCheck({
  documentId,
  currentUnit,
  currentUnitLabel,
  onAskTutorDirect,
}: UnitEndMicroCheckProps) {
  const { locale, workspaceMode } = useApp();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [confidence, setConfidence] = useState<1 | 2 | 3>(2);
  const [saving, setSaving] = useState(false);
  const [savedUnit, setSavedUnit] = useState<number | null>(null);

  if (workspaceMode !== "study") return null;

  const isSavedForUnit = savedUnit === currentUnit;

  const handleSaveRecall = async () => {
    if (!draft.trim() || saving) return;
    setSaving(true);
    try {
      const seeded = await extractConceptsApi({
        documentId,
        unitIndex: currentUnit,
        mode: "toc_fallback",
        locale,
      });
      const conceptId = seeded.concepts[0]?.id ?? null;
      await recordEvidenceApi({
        conceptId,
        documentId,
        eventType: "micro_retrieval",
        assisted: false,
        confidenceLevel: confidence,
        outcomeScore: draft.trim().length >= 25 ? 0.85 : 0.65,
        metadata: {
          unitIndex: currentUnit,
          excerpt: draft.trim().slice(0, 300),
        },
      });
      setSavedUnit(currentUnit);
      setDraft("");
      setOpen(false);
    } catch {
      // keep draft so learner never loses text
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="unit-micro-check"
      className="shrink-0 border-t"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-medium cursor-pointer hover:bg-bg-hover/60 transition-colors"
        style={{ color: isSavedForUnit ? "var(--success)" : "var(--text-secondary)" }}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {isSavedForUnit ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
          )}
          <span className="truncate">
            {isSavedForUnit
              ? locale === "vi"
                ? `Đã ghi nhận tự truy xuất cho ${currentUnitLabel}`
                : `Self-recall logged for ${currentUnitLabel}`
              : locale === "vi"
                ? `Tự giải thích nhanh 1 câu (${currentUnitLabel}) — không cần nhìn tài liệu`
                : `Quick 1-sentence recall (${currentUnitLabel}) — without looking`}
          </span>
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 shrink-0" />
        )}
      </button>

      {open && (
        <div className="space-y-2 border-t border-border-subtle px-3 py-2.5 text-xs">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              locale === "vi"
                ? "Theo trí nhớ của bạn, ý cốt lõi hoặc quy tắc quan trọng nhất của mục này là gì?"
                : "From memory, what is the core idea or rule of this section?"
            }
            className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 text-xs outline-none focus:border-accent"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-[10.5px]">
              <span className="text-text-muted">
                {locale === "vi" ? "Tự tin:" : "Confidence:"}
              </span>
              {([1, 2, 3] as const).map((lvl) => {
                const label =
                  lvl === 1
                    ? locale === "vi"
                      ? "Mơ hồ"
                      : "Low"
                    : lvl === 2
                      ? locale === "vi"
                        ? "Khá nhớ"
                        : "Mid"
                      : locale === "vi"
                        ? "Chắc chắn"
                        : "High";
                const active = confidence === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setConfidence(lvl)}
                    className="rounded-md border px-2 py-0.5 font-medium cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-primary)",
                      borderColor: active
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onAskTutorDirect(
                    locale === "vi"
                      ? `Hãy kiểm tra giúp tôi ý cốt lõi của ${currentUnitLabel}.`
                      : `Check my understanding of the core idea in ${currentUnitLabel}.`,
                    currentUnit
                  );
                }}
                className="rounded-md border border-border-subtle px-2 py-1 text-[11px] text-text-secondary hover:bg-bg-hover cursor-pointer"
              >
                {locale === "vi" ? "Hỏi Gia sư" : "Ask Tutor"}
              </button>
              <button
                type="button"
                disabled={!draft.trim() || saving}
                onClick={() => void handleSaveRecall()}
                className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground hover:bg-accent-hover cursor-pointer disabled:opacity-50"
              >
                {locale === "vi" ? "Lưu tự truy xuất" : "Save recall"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
