"use client";

import { useState } from "react";
import { BookOpen, CheckCircle2, RotateCw, Sparkles } from "lucide-react";
import type { Locale } from "@/lib/i18n/translations";
import { cn } from "@/lib/utils";

type TutorMode = "standard" | "socratic" | "intuitive" | "exam";
type ScaffoldLevel = "L4" | "L3" | "L2" | "L1";

export function ReaderStudioPanel({ locale }: { locale: Locale }) {
  const isVi = locale === "vi";
  const [mode, setMode] = useState<TutorMode>("standard");
  const [focusedUnit, setFocusedUnit] = useState<number | null>(14);

  const answers: Record<TutorMode, { text: string; units: number[] }> = isVi
    ? {
        standard: {
          text: "Theo định lý Bayes, xác suất hậu nghiệm P(H|E) phụ thuộc trực tiếp vào tỷ lệ nền P(H). Khi bệnh chỉ xuất hiện ở 1/10.000 người, 1% dương tính giả vẫn tạo ra ~100 ca giả so với 1 ca thật.",
          units: [12, 14],
        },
        socratic: {
          text: "Thử tưởng tượng 10.000 người đi xét nghiệm với tỷ lệ mắc 1/10.000. Có bao nhiêu người khỏe mạnh bị báo dương tính giả ở độ đặc hiệu 99%? Hãy so con số đó với số ca bệnh thật trước khi kết luận!",
          units: [14],
        },
        intuitive: {
          text: "Hãy ví như chuông báo cháy kêu nhầm 1 lần mỗi 100 ngày, nhưng cả năm mới cháy 1 lần. Khi chuông reo, xác suất báo nhầm vẫn cao hơn cháy thật nhiều lần.",
          units: [12, 14],
        },
        exam: {
          text: "Bẫy thi hay gặp: nhầm P(E|H) với P(H|E). Luôn vẽ bảng 2×2 tần suất tự nhiên (TP, FP, TN, FN) và trích rõ Base Rate P(H) để ăn trọn điểm lập luận.",
          units: [12, 14],
        },
      }
    : {
        standard: {
          text: "By Bayes' theorem, posterior probability P(H|E) scales directly with the base rate P(H). For a 1-in-10,000 condition, a 1% false-positive rate yields ~100 false alarms versus 1 true case.",
          units: [12, 14],
        },
        socratic: {
          text: "Picture 10,000 people tested when prevalence is 1 in 10,000. At 99% specificity, how many healthy people still test positive? Compare that count against the single true case first.",
          units: [14],
        },
        intuitive: {
          text: "Think of a smoke alarm that false-triggers 1 day in 100 while real fires happen once a year. Hearing the alarm still points far more often to burnt toast than a real fire.",
          units: [12, 14],
        },
        exam: {
          text: "Classic exam trap: confusing P(E|H) with P(H|E). Draw a 2×2 natural-frequency table (TP, FP, TN, FN) and state the base rate explicitly for full credit.",
          units: [12, 14],
        },
      };

  const active = answers[mode];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Deep Reader */}
      <div className="lg:col-span-7 rounded-xl border border-border-subtle bg-bg-elevated p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border-subtle pb-2.5 text-[11px] text-text-muted">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-text-secondary">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="truncate">Giao_trinh_Xac_suat_Thong_ke.pdf</span>
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono">
            {isVi ? "Chương 4 · Tr. 112" : "Ch. 4 · P. 112"}
          </span>
        </div>

        <h3
          className="mt-3.5 text-[17px] font-medium text-text-primary"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {isVi ? "4.2. Suy luận Bayes & Cập nhật Niềm tin" : "4.2. Bayesian Inference & Belief Updating"}
        </h3>

        <div className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-text-secondary">
          <div
            className={cn(
              "rounded-lg border p-2.5 transition-all",
              focusedUnit === 12
                ? "border-accent bg-accent-soft/75 ring-2 ring-accent/25"
                : "border-transparent bg-bg-secondary/60"
            )}
          >
            <span className="mr-1.5 rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-accent">
              unit:12
            </span>
            <span>
              {isVi
                ? "Định lý Bayes cập nhật xác suất tiên nghiệm P(H) thành hậu nghiệm P(H|E) khi có bằng chứng mới E, phản ánh độ hợp lý của dữ liệu quan sát."
                : "Bayes' theorem updates prior probability P(H) into posterior P(H|E) upon observing new evidence E proportional to data likelihood."}
            </span>
          </div>

          <div className="rounded-lg border border-border-subtle bg-bg-secondary/80 px-3 py-2 text-center font-mono text-[12px] text-text-primary">
            P(H | E) = [ P(E | H) · P(H) ] / P(E)
          </div>

          <div
            className={cn(
              "rounded-lg border p-2.5 transition-all",
              focusedUnit === 14
                ? "border-accent bg-accent-soft/75 ring-2 ring-accent/25"
                : "border-transparent bg-bg-secondary/60"
            )}
          >
            <span className="mr-1.5 rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-accent">
              unit:14
            </span>
            <span>
              {isVi
                ? "Sai lầm phổ biến nhất là bỏ qua tỷ lệ nền (Base Rate Neglect): ngay cả xét nghiệm nhạy 99%, bệnh cực hiếm vẫn tạo ra nhiều dương tính giả hơn dương tính thật."
                : "The most common real-world error is Base Rate Neglect: even a 99%-accurate test on a rare condition produces more false positives than true ones."}
            </span>
          </div>
        </div>
      </div>

      {/* Right: 4-Mode Grounded AI Tutor */}
      <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-elevated p-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-text-primary">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
              {isVi ? "Gia sư AI · Hybrid RAG" : "AI Tutor · Hybrid RAG"}
            </span>
            <span className="shrink-0 whitespace-nowrap rounded-full border border-success/35 bg-bg-secondary px-2 py-0.5 font-mono text-[10px] font-medium text-text-primary">
              FTS5 + Vector
            </span>
          </div>

          {/* Interactive 4 Tutor Modes */}
          <div className="mt-3 flex flex-wrap gap-1">
            {(["standard", "socratic", "intuitive", "exam"] as TutorMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer",
                  mode === m
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border-subtle bg-bg-secondary text-text-secondary hover:text-text-primary"
                )}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2.5 text-[12.5px]">
            <div className="ml-6 rounded-xl rounded-tr-sm bg-accent-soft px-3 py-2 text-text-primary">
              {isVi
                ? "Tại sao xét nghiệm đúng 99% mà dương tính vẫn có thể sai?"
                : "Why can a 99%-accurate positive test still be wrong?"}
            </div>
            <div className="rounded-xl rounded-tl-sm border border-border-subtle bg-bg-secondary/75 p-3 leading-relaxed text-text-secondary">
              <p>{active.text}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {active.units.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setFocusedUnit(u)}
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors cursor-pointer",
                      focusedUnit === u
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-accent/40 bg-accent-soft text-accent hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    [[unit:{u}]]
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-3 text-[11px] text-text-muted">
          {isVi
            ? "Bấm đổi 4 chế độ hoặc nhấn [[unit:12]] / [[unit:14]] để chiếu sáng đúng đoạn gốc."
            : "Toggle the 4 modes or click [[unit:12]] / [[unit:14]] to highlight the exact source passage."}
        </p>
      </div>
    </div>
  );
}

export function StudyFsrsPanel({ locale }: { locale: Locale }) {
  const isVi = locale === "vi";
  const [scaffold, setScaffold] = useState<ScaffoldLevel>("L2");
  const [confidence, setConfidence] = useState<1 | 2 | 3>(2);
  const [flipped, setFlipped] = useState(false);
  const [ratingMsg, setRatingMsg] = useState<string | null>(null);

  const scaffoldHints: Record<ScaffoldLevel, string> = isVi
    ? {
        L4: "Gợi ý sâu (L4): Công thức gồm 3 thành phần — tỷ lệ nền P(H), độ nhạy P(E|H) và xác suất biên P(E).",
        L3: "Gợi ý vừa (L3): Đừng nhầm xác suất dương tính khi có bệnh với xác suất có bệnh khi dương tính.",
        L2: "Gợi ý nhẹ (L2): Nhớ yếu tố 'Base Rate' trong mẫu số.",
        L1: "L1 · Tự truy hồi hoàn toàn không gợi ý (được tính bằng chứng chứng thực Mastery).",
      }
    : {
        L4: "Deep Cue (L4): Combine 3 pieces—prior P(H), sensitivity P(E|H), and marginal P(E).",
        L3: "Medium Cue (L3): Don't swap P(Positive | Disease) with P(Disease | Positive).",
        L2: "Light Cue (L2): Account for the Base Rate in the denominator.",
        L1: "L1 · Unassisted free recall (counts toward Verified Mastery evidence).",
      };

  const ratings = isVi
    ? [
        { label: "Quên", next: "10 phút", tone: "text-danger border-danger/30 bg-danger-soft/60" },
        { label: "Khó", next: "2 ngày", tone: "text-warning border-warning/35 bg-warning-soft" },
        { label: "Tốt", next: "6 ngày", tone: "text-accent border-accent/35 bg-accent-soft/70" },
        { label: "Dễ", next: "14 ngày", tone: "text-success border-success/35 bg-success-soft/70" },
      ]
    : [
        { label: "Again", next: "10m", tone: "text-danger border-danger/30 bg-danger-soft/60" },
        { label: "Hard", next: "2d", tone: "text-warning border-warning/35 bg-warning-soft" },
        { label: "Good", next: "6d", tone: "text-accent border-accent/35 bg-accent-soft/70" },
        { label: "Easy", next: "14d", tone: "text-success border-success/35 bg-success-soft/70" },
      ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: Fading Scaffold + Confidence Calibration */}
      <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-elevated p-4">
        <div>
          <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
            <span>/study · FADING SCAFFOLD</span>
            <span className="text-accent">κ = 0.84</span>
          </div>

          <p className="mt-2.5 text-[12.5px] font-semibold text-text-primary">
            {isVi ? "Chọn mức Giàn giáo (L4 → L1)" : "Fading Scaffold Level (L4 → L1)"}
          </p>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {(["L4", "L3", "L2", "L1"] as ScaffoldLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setScaffold(lvl)}
                className={cn(
                  "rounded-lg border py-1.5 font-mono text-[11.5px] font-semibold transition-colors cursor-pointer",
                  scaffold === lvl
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border-subtle bg-bg-secondary text-text-secondary hover:text-text-primary"
                )}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-border-subtle bg-bg-secondary/70 p-2.5 text-[12px] leading-relaxed text-text-secondary">
            {scaffoldHints[scaffold]}
          </div>

          <p className="mt-4 text-[12px] font-semibold text-text-primary">
            {isVi ? "Mức tự tin trước khi mở đáp án:" : "Pre-answer confidence rating:"}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {([1, 2, 3] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setConfidence(lvl)}
                className={cn(
                  "rounded-lg border py-1.5 text-[11px] font-medium transition-colors cursor-pointer",
                  confidence === lvl
                    ? "border-accent bg-accent-soft text-accent font-semibold"
                    : "border-border-subtle bg-bg-secondary text-text-muted hover:text-text-primary"
                )}
              >
                {lvl === 1
                  ? isVi ? "1 · Đoán" : "1 · Guess"
                  : lvl === 2
                    ? isVi ? "2 · Khá chắc" : "2 · Fairly sure"
                    : isVi ? "3 · Rất chắc" : "3 · Certain"}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 rounded-lg bg-success-soft/60 px-3 py-2 text-[11px] text-success">
          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
          {scaffold === "L1"
            ? isVi
              ? "Đủ điều kiện ghi nhận bằng chứng Mastery không gợi ý."
              : "Qualifies as unassisted Verified Mastery evidence."
            : isVi
              ? "Ghi nhận lượt ôn có hỗ trợ — chưa nâng hạng chứng thực."
              : "Logged as assisted recall — awaits L1 proof for Verified tier."}
        </div>
      </div>

      {/* Right: Interactive FSRS Flashcard */}
      <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-border-subtle bg-bg-elevated p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono text-text-muted">
          <span>ts-fsrs · Q&amp;A · PROBABILITY</span>
          <span className="shrink-0 whitespace-nowrap text-success">
            {isVi ? "Mục tiêu nhớ 94%" : "94% target retention"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((v) => !v)}
          className="mt-3 flex min-h-[168px] w-full flex-col justify-between rounded-xl border border-border-strong/70 bg-bg-secondary/65 p-4 text-left transition-all hover:border-accent/60 cursor-pointer"
        >
          <span className="font-mono text-[10.5px] uppercase tracking-wider text-accent">
            {flipped ? (isVi ? "Mặt sau · Đáp án & Liên kết" : "Back · Answer & Grounding") : isVi ? "Mặt trước · Bấm để lật" : "Front · Click to flip"}
          </span>

          <p className="my-3 text-[14.5px] font-medium leading-relaxed text-text-primary">
            {flipped
              ? isVi
                ? "Vì bỏ qua tỷ lệ nền (Base Rate Neglect): với bệnh hiếm 1/10.000, tỷ lệ dương tính giả 1% vẫn tạo ra ~100 ca dương tính giả so với 1 ca bệnh thật."
                : "Due to Base Rate Neglect: at 1-in-10,000 prevalence, a 1% false-positive rate yields ~100 false positives versus just 1 true case."
              : isVi
                ? "Trong suy luận Bayes, tại sao một xét nghiệm có độ chính xác 99% vẫn có thể cho kết quả dương tính sai phần lớn thời gian?"
                : "In Bayesian inference, why can a 99%-accurate test still yield mostly false positives?"}
          </p>

          <span className="inline-flex items-center gap-1 text-[11px] text-text-muted">
            <RotateCw className="h-3 w-3" />
            {flipped ? (isVi ? "Bấm lại để xem câu hỏi" : "Click to return to prompt") : isVi ? "Tự trả lời trước khi lật thẻ" : "Recall silently before flipping"}
          </span>
        </button>

        <div className="mt-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ratings.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() =>
                  setRatingMsg(
                    isVi
                      ? `FSRS đã hẹn ôn sau ${r.next} (tự tin mức ${confidence}/3, ${scaffold}).`
                      : `FSRS scheduled next review in ${r.next} (confidence ${confidence}/3, ${scaffold}).`
                  )
                }
                className={cn(
                  "rounded-lg border px-2 py-2 text-center transition-transform hover:-translate-y-0.5 cursor-pointer",
                  r.tone
                )}
              >
                <div className="text-[12px] font-semibold">{r.label}</div>
                <div className="font-mono text-[10px] opacity-85">{r.next}</div>
              </button>
            ))}
          </div>
          {ratingMsg && (
            <p className="mt-2 font-mono text-[11px] text-accent">{ratingMsg}</p>
          )}
        </div>
      </div>
    </div>
  );
}
