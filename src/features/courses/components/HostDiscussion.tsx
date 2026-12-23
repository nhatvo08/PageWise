import { useState, useRef, useEffect } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import type { CourseStudioItem, CrossDocCitation } from "../schemas";
import { primary, soft } from "./NotebookDialog";
type Question = { turn: number; question: string; turns: { speaker: string; text: string; citationIndex: number }[] };
type Speech = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
};
export function HostDiscussion({
  item,
  turn,
  pause,
  resume,
}: {
  item: CourseStudioItem;
  turn: number;
  pause: () => void;
  resume: () => void;
}) {
  const { t, locale } = useApp(),
    [active, join] = useState<number | null>(null),
    [q, set] = useState(""),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const mic = useRef<Speech | null>(null);
  const speech =
    typeof window === "undefined"
      ? null
      : (window as Window & { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech });
  const Recognition = speech?.SpeechRecognition || speech?.webkitSpeechRecognition;
  useEffect(
    () => () => {
      mic.current?.abort();
    },
    [],
  );
  function listen() {
    if (!Recognition) return;
    const m = (mic.current = new Recognition());
    m.lang = locale === "vi" ? "vi-VN" : "en-US";
    m.onresult = (e) => set(e.results[0][0].transcript);
    m.onerror = () => report(t("nbRetry"));
    m.start();
  }
  async function submit() {
    wait(true);
    report("");
    try {
      const answer = await apiFetch<Question>("/api/courses/" + item.courseId + "/studio/" + item.id + "/audio/ask", {
        method: "POST",
        body: { turn: active, question: q },
      });
      set("");
      window.dispatchEvent(new Event("pw-studio"));
      if (!window.speechSynthesis) {
        report(t("nbNoSpeech"));
        return;
      }
      for (const line of answer.turns) {
        const u = new SpeechSynthesisUtterance(line.text);
        u.lang = locale === "vi" ? "vi-VN" : "en-US";
        u.pitch = line.speaker === "A" ? 0.95 : 1.12;
        window.speechSynthesis.speak(u);
      }
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return active === null ? (
    <button
      className={soft + " text-xs"}
      onClick={() => {
        pause();
        join(turn);
      }}
    >
      {t("nbJoin2")}
    </button>
  ) : (
    <div className="grid gap-2 rounded-xl border border-[var(--border-subtle)] p-3 text-xs">
      <textarea
        className="rounded-lg border p-2"
        placeholder={t("nbQ")}
        value={q}
        maxLength={1000}
        onChange={(e) => set(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {Recognition && (
          <button className={soft} onClick={listen}>
            {t("nbMic2")}
          </button>
        )}
        <button className={primary} disabled={busy || !q.trim()} onClick={submit}>
          {busy ? "…" : t("nbSend2")}
        </button>
        <button
          className={soft}
          disabled={busy}
          onClick={() => {
            mic.current?.abort();
            window.speechSynthesis?.cancel();
            join(null);
            resume();
          }}
        >
          {t("nbResume2")}
        </button>
      </div>
      {error}
    </div>
  );
}
export function HostReplies({
  item,
  index,
  inspect,
}: {
  item: CourseStudioItem;
  index: number;
  inspect: (c: CrossDocCitation) => void;
}) {
  const questions = (item.payload.questions || []) as Question[];
  return questions
    .filter((q) => q.turn === index)
    .map((q, i) => (
      <div className="mt-2 space-y-2 rounded-lg bg-[var(--accent-soft)] p-3" key={i} onClick={(e) => e.stopPropagation()}>
        <strong>{q.question}</strong>
        {q.turns.map((line, j) => (
          <p key={j}>
            {line.speaker} · {line.text}{" "}
            <button onClick={() => inspect(item.citations[line.citationIndex - 1])}>[{line.citationIndex}]</button>
          </p>
        ))}
      </div>
    ));
}
