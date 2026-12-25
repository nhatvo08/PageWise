import { useState, useEffect } from "react";
import Link from "next/link";
import { apiFetch } from "@/shared/api/http-client";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDetail } from "../schemas";
import type { StudyPlan } from "../mastery-models";
import { primary, soft } from "./NotebookDialog";
import { getTodayKey } from "@/lib/utils";
export function CourseStudyPlanPanel({
  course,
  open,
  exam,
}: {
  course: CourseDetail;
  open: (id: string, n: number) => void;
  exam: (id: string, start: number, end: number) => void;
}) {
  const { t, locale } = useApp(),
    [plan, set] = useState<StudyPlan | null>(null),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const [weights, weight] = useState<Record<string, number>>({});
  const base = "/api/courses/" + course.id + "/study-plan";
  useEffect(() => {
    let live = true;
    const load = () => {
      apiFetch<{ plan: StudyPlan | null }>(base)
        .then((res) => {
          if (live) {
            set(res.plan);
            weight(res.plan?.weights || {});
          }
        })
        .catch((e) => report(String(e)));
    };
    load();
    window.addEventListener("pw-indexed", load);
    return () => {
      live = false;
      window.removeEventListener("pw-indexed", load);
    };
  }, [base]);
  async function change(id?: string, status?: string) {
    wait(true);
    report("");
    try {
      const res = await apiFetch<{ plan: StudyPlan }>(base, {
        method: id ? "PATCH" : "POST",
        body: id ? { id, status } : { weights, locale },
      });
      set(res.plan);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-4 text-sm">
      {course.examDate && (
        <p>
          {course.examDate} · {Math.max(0, Math.round((Date.parse(course.examDate) - Date.parse(getTodayKey())) / 86400000))}{" "}
          {t("nbDays2")}
        </p>
      )}
      <details>
        <summary>{t("nbWeight2")}</summary>
        {course.documents.map((d) => (
          <label key={d.id} className="flex justify-between gap-2 py-1">
            {d.title}
            <input
              type="range"
              min={1}
              max={5}
              value={weights[d.id] ?? { core: 4, slides: 3, paper: 2, reference: 1 }[d.role]}
              onChange={(e) => weight({ ...weights, [d.id]: +e.target.value })}
            />
          </label>
        ))}
      </details>
      <button className={primary} disabled={busy || !course.documents.length} onClick={() => change()}>
        {busy ? "…" : plan ? t("nbRebuild2") : t("nbBuild2")}
      </button>
      {error && <p role="alert">{error}</p>}
      {plan && (
        <>
          <progress value={plan.steps.filter((s) => s.status === "done").length} max={plan.steps.length} className="mx-3" />
          {plan.ai ? "AI" : t("nbPlanLocal")}
          {plan.steps.map((s) => (
            <article key={s.id} className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-4">
              <header className="flex flex-wrap justify-between gap-2">
                <strong>
                  {s.date} · {course.documents.find((d) => d.id === s.documentId)?.title} · {s.unitIndex}–{s.end}
                </strong>
                <select disabled={busy} value={s.status} onChange={(e) => change(s.id, e.target.value)}>
                  {["todo", "in_progress", "done"].map((v, i) => (
                    <option key={v} value={v}>
                      {t("nbProgress2").split("|")[i]}
                    </option>
                  ))}
                </select>
              </header>
              <p className={s.status === "done" ? "line-through" : ""}>{s.goal}</p>
              <p className="text-xs opacity-75">{s.practice}</p>
              <div className="flex flex-wrap gap-2 text-xs">
                <button className={soft} onClick={() => open(s.documentId, s.unitIndex)}>
                  {t("nbStage")}
                </button>
                <Link href={"/flashcards/review?documentId=" + s.documentId} className={soft}>
                  {t("nbReview2")}
                </Link>
                <button className={soft} onClick={() => exam(s.documentId, s.unitIndex, s.end)}>
                  {t("nbExam2")}
                </button>
              </div>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
