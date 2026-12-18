"use client";

import { useEffect, useState, useMemo } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { examSessionsApi } from "../api";
import type { CourseExamRequestInput, CourseExamSession } from "../schemas";

import { draftKey, restoreExamDraft } from "../drafts";

export function useExamSessions(courseId: string, onSubmitted?: () => void) {
  const { t } = useApp();
  const api = useMemo(() => examSessionsApi(courseId), [courseId]);
  const [sessions, setSessions] = useState<CourseExamSession[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const current = sessions.find(s => s.id === selected);
  const selectionKey = "pw_exam_selected_v1:" + courseId;

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    api.list().then(({ sessions: rows }) => {
      if (ignore) return;
      let preferred = "";
      try {
        preferred = sessionStorage.getItem(selectionKey) || "";
      } catch { setStorageError(true); }
      const restored = rows.map(row => {
        if (row.submittedAt !== null) return row;
        try {
          return restoreExamDraft(courseId, row, localStorage);
        } catch {
          setStorageError(true);
          return row;
        }
      });
      setSessions(restored);
      setSelected(restored.find(s => s.id === preferred)?.id ?? restored[0]?.id ?? "");
    }).catch(() => {
      if (!ignore) setErrorMsg(t("examHistoryError"));
    }).finally(() => {
      if (!ignore) setLoading(false);
    });
    return () => { ignore = true; };
  }, [api, courseId, selectionKey, t]);

  function select(id: string) {
    setSelected(id);
    setErrorMsg(null);
    try { sessionStorage.setItem(selectionKey, id); } catch { setStorageError(true); }
  }

  function answer(questionId: string, value: string) {
    if (!current || current.submittedAt !== null || loading) return;
    const answers = { ...current.answers, [questionId]: value };
    setSessions(rows => rows.map(row => row.id === selected ? { ...row, answers } : row));
    try {
      localStorage.setItem(draftKey(courseId, selected), JSON.stringify(answers));
      setStorageError(false);
    } catch { setStorageError(true); }
  }

  async function generate(input: Partial<CourseExamRequestInput>) {
    if (loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { session } = await api.start(input);
      setSessions(rows => [session, ...rows]);
      select(session.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t("examHistoryError"));
    } finally { setLoading(false); }
  }

  async function submit() {
    if (!current || current.submittedAt !== null || loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const { session } = await api.submit(current.id, current.answers);
      setSessions(rows => rows.map(row => row.id === session.id ? session : row));
      try { localStorage.removeItem(draftKey(courseId, session.id)); } catch { setStorageError(true); }
      onSubmitted?.();
    } catch { setErrorMsg(t("examSaveError")); }
    finally { setLoading(false); }
  }

  return {
    sessions, selected, select, loading, generate, submit, answer,
    exam: current?.exam, answers: current?.answers ?? {}, submitted: Boolean(current?.submittedAt),
    errorMsg: errorMsg || (storageError ? t("examDraftError") : null), setErrorMsg,
  };
}
