"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { Button } from "@/components/ui";
import {
  fetchStudyLauncherApi,
  startStudySessionApi,
  submitStudyStepApi,
} from "../api";
import type {
  CreateStudySessionInput,
  StudyLauncherContext,
  StudySessionState,
  SubmitStudyStepInput,
} from "../schemas";
import { StudySessionLauncher } from "./StudySessionLauncher";
import { SessionStepCard } from "./SessionStepCard";
import { SessionReceiptView } from "./SessionReceiptView";

export function StudySessionWorkspace() {
  const { locale } = useApp();
  const [context, setContext] = useState<StudyLauncherContext | null>(null);
  const [session, setSession] = useState<StudySessionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadContext = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ctx = await fetchStudyLauncherApi();
      setContext(ctx);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load study session");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const handleStart = async (input: CreateStudySessionInput) => {
    setStarting(true);
    setError(null);
    try {
      const res = await startStudySessionApi(input);
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
    } finally {
      setStarting(false);
    }
  };

  const handleResume = () => {
    if (context?.activeSession) {
      setSession(context.activeSession);
    }
  };

  const handleCompleteStep = async (payload: SubmitStudyStepInput) => {
    if (!session || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitStudyStepApi(session.id, payload);
      setSession(res.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save step");
    } finally {
      setSubmitting(false);
    }
  };

  const handleNewSession = () => {
    setSession(null);
    void loadContext();
  };

  if (loading && !context) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-16 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </main>
    );
  }

  const completedIds = new Set(session?.completedSteps.map((s) => s.stepId) ?? []);
  const nextItem = session?.items.find((i) => !completedIds.has(i.id)) ?? null;
  const completedCount = session?.completedSteps.length ?? 0;
  const totalCount = session?.items.length ?? 0;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 100;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 sm:px-8 space-y-5">
      {error && (
        <div className="rounded-xl bg-danger-soft px-4 py-2.5 text-xs text-danger">
          {error}
        </div>
      )}

      {!session && context ? (
        <StudySessionLauncher
          context={context}
          starting={starting}
          onStart={handleStart}
          onResume={handleResume}
        />
      ) : session && session.status === "completed" && session.receipt ? (
        <SessionReceiptView
          receipt={session.receipt}
          onNewSession={handleNewSession}
        />
      ) : session && nextItem ? (
        <div className="mx-auto max-w-2xl space-y-4">
          {/* Calm Progress Header */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-text-primary">
                {locale === "vi"
                  ? `Bước ${completedCount + 1} / ${totalCount}`
                  : `Step ${completedCount + 1} / ${totalCount}`}
                {session.deferredCount > 0 && (
                  <span className="ml-2 font-normal text-text-muted">
                    {locale === "vi"
                      ? `· Đã lọc ${totalCount} mục ưu tiên nhất`
                      : `· Prioritized top ${totalCount} items`}
                  </span>
                )}
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() =>
                  void handleCompleteStep({
                    action: "finish",
                    activeDeltaSeconds: 15,
                  })
                }
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{locale === "vi" ? "Kết thúc & xuất biên bản" : "Finish & receipt"}</span>
              </Button>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-secondary">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <SessionStepCard
            item={nextItem}
            submitting={submitting}
            onComplete={handleCompleteStep}
          />
        </div>
      ) : (
        <div className="mx-auto max-w-xl rounded-2xl border border-border-subtle bg-bg-elevated p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-text-primary">
            {locale === "vi"
              ? "Không có mục cần ôn trong phạm vi này."
              : "Nothing due in this scope right now."}
          </p>
          <Button variant="primary" size="sm" onClick={handleNewSession}>
            {locale === "vi" ? "Quay lại chọn phiên" : "Back to launcher"}
          </Button>
        </div>
      )}
    </main>
  );
}
