import { ClipboardCheck, Loader2, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BloomLevel } from "@/contracts";
type QuizType = "mcq" | "mixed" | "open";
interface Props {
  count: number;
  setCount: (n: number) => void;
  quizType: QuizType;
  setQuizType: (v: QuizType) => void;
  bloomLevel: BloomLevel;
  setBloomLevel: (b: BloomLevel) => void;
  focusWeakSpots: boolean;
  setFocusWeakSpots: (v: boolean) => void;
  hasDocuments: boolean;
  loading: boolean;
  handleGenerate: () => Promise<void>;
}
export function ExamSetup({
  count,
  setCount,
  quizType,
  setQuizType,
  bloomLevel,
  setBloomLevel,
  focusWeakSpots,
  setFocusWeakSpots,
  hasDocuments,
  loading,
  handleGenerate,
}: Props) {
  const { t, locale } = useApp();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <ClipboardCheck className="h-4 w-4" style={{ color: "var(--accent)" }} />
        <h2 className="text-sm font-bold">{t("courseTabExam")}</h2>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {[4, 6, 8, 10, 12].map((n) => (
            <option key={n} value={n}>
              {n} {locale === "vi" ? "câu" : "Qs"}
            </option>
          ))}
        </select>

        <select
          value={quizType}
          onChange={(e) => setQuizType(e.target.value as "mixed" | "mcq" | "open")}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="mixed">{locale === "vi" ? "Hỗn hợp" : "Mixed"}</option>
          <option value="mcq">MCQ</option>
          <option value="open">{locale === "vi" ? "Tự luận" : "Open"}</option>
        </select>

        <select
          value={bloomLevel}
          onChange={(e) => setBloomLevel(e.target.value as BloomLevel)}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="adaptive_mix">Adaptive Mix</option>
          <option value="understand">Understand</option>
          <option value="apply">Apply</option>
          <option value="case_study">Case Study</option>
        </select>

        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={focusWeakSpots} onChange={(e) => setFocusWeakSpots(e.target.checked)} />
          <span>{locale === "vi" ? "Ưu tiên lỗ hổng" : "Focus weak spots"}</span>
        </label>

        <button
          type="button"
          disabled={!hasDocuments || loading}
          onClick={() => void handleGenerate()}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span>{locale === "vi" ? "Tạo đề thi môn" : "Generate Exam"}</span>
        </button>
      </div>
    </div>
  );
}
