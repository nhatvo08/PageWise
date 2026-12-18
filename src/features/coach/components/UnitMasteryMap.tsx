"use client";

import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  MessageSquare,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitMasteryItem } from "@/lib/learning/mastery";

interface UnitMasteryMapProps {
  units: UnitMasteryItem[];
  offline?: boolean;
  weakSpots: UnitMasteryItem[];
  onNavigate: (unitIndex: number) => void;
  onLaunchRemedialQuiz: (unitIndex?: number, remedial?: boolean) => void;
  onAskTutor: (prompt: string, unitIndex: number) => void;
}

export function UnitMasteryMap({
  units,
  offline,
  weakSpots,
  onNavigate,
  onLaunchRemedialQuiz,
  onAskTutor,
}: UnitMasteryMapProps) {
  const { t, locale } = useApp();

  const statusMeta = (status: UnitMasteryItem["status"]) => {
    switch (status) {
      case "weak":
        return {
          label: t("coachStatusWeak"),
          bg: "var(--danger-soft)",
          color: "var(--danger)",
        };
      case "developing":
        return {
          label: t("coachStatusDeveloping"),
          bg: "rgba(217, 119, 6, 0.14)",
          color: "#d97706",
        };
      case "strong":
        return {
          label: t("coachStatusStrong"),
          bg: "var(--accent-soft)",
          color: "var(--accent)",
        };
      default:
        return {
          label: t("coachStatusUntested"),
          bg: "var(--bg-secondary)",
          color: "var(--text-muted)",
        };
    }
  };

  const askTutorForUnit = (u: UnitMasteryItem) => {
    const gaps =
      u.missedTopics.length > 0
        ? u.missedTopics.join("; ")
        : u.feynmanVerdict || "";
    const prompt =
      locale === "vi"
        ? `Mình đang yếu ở ${u.unitLabel}${gaps ? ` (các điểm hay sai: ${gaps})` : ""}. Hãy giải thích lại bản chất trực quan nhất rồi đặt 1 câu hỏi kiểm tra ngắn cho mình.`
        : `I am struggling with ${u.unitLabel}${gaps ? ` (missed areas: ${gaps})` : ""}. Please re-explain the core intuition clearly and give me 1 short check question.`;
    onAskTutor(prompt, u.unitIndex);
  };

  if (units.length === 0) {
    return (
      <div
        className="rounded-xl border p-5 text-center text-xs"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        {t("coachEmptyState")}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {weakSpots.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <AlertTriangle
              className="h-3.5 w-3.5"
              style={{ color: "var(--danger)" }}
            />
            <span>
              {t("coachWeakSpotsTitle")} ({weakSpots.length})
            </span>
          </div>

          <div className="space-y-2">
            {weakSpots.slice(0, 5).map((u) => (
              <div
                key={`weak-${u.unitIndex}`}
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--danger)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(u.unitIndex)}
                    className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:underline"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: "var(--danger)" }}
                    />
                    <span className="truncate">{u.unitLabel}</span>
                  </button>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: "var(--danger-soft)",
                      color: "var(--danger)",
                    }}
                  >
                    {u.masteryScore ?? 0}%
                  </span>
                </div>

                {u.missedTopics.length > 0 && (
                  <ul
                    className="list-disc pl-4 space-y-0.5 text-[11px]"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {u.missedTopics.slice(0, 2).map((topic, i) => (
                      <li key={i} className="line-clamp-1">
                        {topic}
                      </li>
                    ))}
                  </ul>
                )}

                {u.latestFeynmanScore !== null && u.latestFeynmanScore < 68 && (
                  <p
                    className="text-[11px] flex items-center gap-1"
                    style={{ color: "var(--danger)" }}
                  >
                    <Brain className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      Feynman: {u.latestFeynmanScore}/100
                      {u.feynmanVerdict ? ` — ${u.feynmanVerdict}` : ""}
                    </span>
                  </p>
                )}

                {!offline && <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onLaunchRemedialQuiz(u.unitIndex, true)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    <ClipboardCheck className="h-3 w-3" />
                    <span>{t("coachQuizThisUnit")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => askTutorForUnit(u)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span>{t("coachAskTutor")}</span>
                  </button>
                </div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <CheckCircle2
            className="h-3.5 w-3.5"
            style={{ color: "var(--accent)" }}
          />
          <span>{t("coachMasteryMapTitle")}</span>
        </div>

        <div className="space-y-2">
          {units.map((u) => {
            const meta = statusMeta(u.status);
            const barWidth = u.masteryScore !== null ? u.masteryScore : 0;
            return (
              <div
                key={`unit-${u.unitIndex}`}
                className="rounded-xl border p-2.5 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(u.unitIndex)}
                    className="inline-flex items-center gap-1 text-xs font-semibold truncate cursor-pointer hover:underline"
                  >
                    <MapPin
                      className="h-3 w-3 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="truncate">{u.unitLabel}</span>
                  </button>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0"
                    style={{ backgroundColor: meta.bg, color: meta.color }}
                  >
                    {u.masteryScore !== null
                      ? `${u.masteryScore}% · ${meta.label}`
                      : meta.label}
                  </span>
                </div>

                <div
                  className="h-1.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--bg-secondary)" }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor: meta.color,
                    }}
                  />
                </div>

                <div
                  className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {u.fallbackQuizAt !== undefined && (
                    <span>{t("coachPriorScore")} {new Date(u.fallbackQuizAt).toLocaleString(locale)}</span>
                  )}
                  {u.quizTotal === 1 && !u.flashcardsReviewed && u.latestFeynmanScore === null && (
                    <span>{t("coachLimited")}</span>
                  )}
                  {u.quizTotal > 0 && (
                    <span>
                      {t("coachUnitQuiz")}: {Math.round(u.quizCorrect * 10) / 10}/
                      {u.quizTotal}
                    </span>
                  )}
                  {u.latestFeynmanScore !== null && (
                    <span>Feynman: {u.latestFeynmanScore}/100</span>
                  )}
                  {u.flashcardsTotal > 0 && (
                    <span>
                      {t("coachUnitCards")}: {u.flashcardsReviewed}/
                      {u.flashcardsTotal}
                      {u.avgFlashcardStability !== null
                        ? ` (${t("coachUnitStability")} ${u.avgFlashcardStability}d)`
                        : ""}
                    </span>
                  )}
                  {(u.notesCount > 0 || u.highlightsCount > 0) && (
                    <span>
                      {t("coachUnitNotes")}: {u.notesCount} · HL:{" "}
                      {u.highlightsCount}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
