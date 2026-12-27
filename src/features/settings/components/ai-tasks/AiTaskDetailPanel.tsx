import { useEffect, useState } from "react";
import { Play, Copy, RotateCcw, Loader2, Cpu, Plus, Activity } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { AiTaskDescriptor, SettingTier } from "@/core";
import { apiFetch } from "@/shared/api/http-client";
import type { ProviderRow } from "../../types";
import { type Editor, type Inspection, type Entry, button, compatible, taskModel } from "./shared";
import { AiTaskBasicTab } from "./AiTaskBasicTab";
import { AiTaskAdvancedTab } from "./AiTaskAdvancedTab";
import { AiTaskExpertTab } from "./AiTaskExpertTab";
import { Params } from "./Fields";

interface TestResult {
  ok: boolean;
  error?: string;
  latencyMs: number;
  effectiveModel?: string;
  providerName?: string;
  preview?: string;
  reasoningPreview?: string;
  inputTokens?: number;
  outputTokens?: number;
}
const tiers = ["basic", "advanced", "expert"] as const;

function computeTierCounts(value: Entry, task: AiTaskDescriptor): Record<SettingTier, number> {
  const counts: Record<SettingTier, number> = { basic: 0, advanced: 0, expert: 0 };
  for (const key of Object.keys(value)) {
    if (key === "taskParams") continue;
    if (["providerId", "model", "presetId"].includes(key)) counts.basic++;
    else if (
      key.endsWith("Override") ||
      key.startsWith("custom") ||
      key === "contextWindow" ||
      key === "openaiApiMode"
    ) {
      counts.expert++;
    } else {
      counts.advanced++;
    }
  }
  for (const p of task.taskParams ?? []) {
    if (value.taskParams?.[p.key] !== undefined) counts[p.tier]++;
  }
  return counts;
}

function TaskModelHeader({
  t,
  hasProviders,
  provider,
  model,
  busy,
  canTest,
  onRun,
  onAddProvider,
}: {
  t: ReturnType<typeof useApp>["t"];
  hasProviders: boolean;
  provider: ProviderRow | undefined;
  model: string | undefined;
  busy: boolean;
  canTest: boolean;
  onRun: () => void;
  onAddProvider: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-bg-secondary p-3">
      <Cpu size={18} className="shrink-0 text-text-secondary" />
      {hasProviders ? (
        <>
          <div className="min-w-0 flex-[1_1_130px] space-y-0.5">
            <p className="text-[11px] text-text-secondary">
              {[t("taskSavedModel"), provider?.name].filter(Boolean).join(" · ")}
            </p>
            <p className={model ? "font-mono text-[13px] font-medium" : "text-text-secondary"}>
              {model || t("taskSelectProvider")}
            </p>
          </div>
          <div className="space-y-1 text-right">
            <button
              title={t("taskTestHint")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-50"
              onClick={onRun}
              disabled={busy || !canTest}
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              {t("taskTest")}
            </button>
            {provider && model && <p className="text-[10px] text-text-secondary">{t("taskTestCost")}</p>}
          </div>
        </>
      ) : (
        <>
          <p className="min-w-0 flex-[1_1_160px] leading-5 text-text-secondary">{t("taskNoProviderHint")}</p>
          <button
            onClick={onAddProvider}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-2 font-medium text-accent-foreground"
          >
            <Plus size={15} />
            {t("addProvider")}
          </button>
        </>
      )}
    </div>
  );
}

function TaskTestResultBanner({ test }: { test: TestResult }) {
  const summary =
    test.error ??
    [
      test.providerName,
      test.effectiveModel,
      (test.inputTokens ?? 0) + " ↓ " + (test.outputTokens ?? 0) + " ↑",
    ].join(" · ");
  return (
    <div
      role="status"
      className={"rounded-lg p-3 " + (test.ok ? "bg-accent-soft" : "bg-danger-soft text-danger")}
    >
      {test.latencyMs} ms · {summary}
      <p className="mt-1 whitespace-pre-wrap">
        {test.preview} {test.reasoningPreview}
      </p>
    </div>
  );
}

function TaskDetailFooter({
  t,
  custom,
  stats,
  onClone,
  onReset,
}: {
  t: ReturnType<typeof useApp>["t"];
  custom: boolean;
  stats: Inspection["telemetry"] | undefined;
  onClone: () => void;
  onReset: () => void;
}) {
  return (
    <footer className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
      <button className={button} onClick={onClone}>
        <Copy size={14} />
        {t("taskClone")}
      </button>
      <button
        className={button + " ml-auto enabled:hover:text-danger"}
        disabled={!custom}
        onClick={onReset}
      >
        <RotateCcw size={14} />
        {t("taskReset")}
      </button>
      {stats && stats.count > 0 && (
        <p className="flex w-full items-center gap-1.5 pt-1 text-[11px] tabular-nums text-text-secondary">
          <Activity size={14} />
          {stats.count} {t("taskCalls")} · {stats.avgLatencyMs} ms · {(stats.errorRate * 100).toFixed(1)}%{" "}
          {t("taskErrors")} · ${stats.costUsd.toFixed(5)}
        </p>
      )}
    </footer>
  );
}

export function AiTaskDetailPanel(
  props: Editor & {
    replace: (v: Entry) => void;
    clone: () => void;
    focusPrompt?: boolean;
    variables: Record<string, string>;
    query: string;
    status: string;
    inherited: Entry;
    onAddProvider: () => void;
  },
) {
  const { t, locale } = useApp();
  const { task, value, replace, query, status } = props;
  const [tier, setTier] = useState<SettingTier>(props.focusPrompt ? "advanced" : "basic");
  const [resolved, setResolved] = useState<(Inspection & { settings: string })>();
  const [error, setError] = useState("");
  const [test, setTest] = useState<(TestResult & { settings: string })>();
  const settings = JSON.stringify([query, value]);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (status === "saving" || status === "error") return;
    const controller = new AbortController();
    apiFetch<Inspection>("/api/settings/ai-tasks/resolved?" + query, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setResolved({ ...data, settings });
          setError("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [query, status, test, settings]);

  const run = async () => {
    setTest(undefined);
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<TestResult>("/api/settings/ai-tasks/test", {
        method: "POST",
        body: { ...Object.fromEntries(new URLSearchParams(query)), draftOverride: value },
      });
      setTest({ ...result, settings });
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const counts = computeTierCounts(value, task);
  const custom = Object.keys(value).length > 0;
  const hasProviders = props.providers.some((p) => compatible(p, task));
  const draft = taskModel(task, props.providers, { ...props.inherited, ...value });
  const current = resolved?.settings === settings ? resolved : undefined;
  const provider = current
    ? props.providers.find((p) => p.id === current.effectiveConfig.providerId)
    : draft.provider;
  const model = current ? current.effectiveConfig.model : draft.model;
  const canTest = Boolean(provider && model && status !== "saving" && status !== "error");
  const editor = { ...props, resolved };

  return (
    <article className="min-w-0 space-y-4 p-4 @min-[760px]:p-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold tracking-tight">
            {locale === "vi" ? task.labelVi : task.labelEn}
          </h2>
          <span
            className={
              "rounded-full px-2.5 py-1 text-[11px] font-medium " +
              (custom ? "bg-accent-soft text-accent" : "bg-bg-secondary text-text-secondary")
            }
          >
            {custom ? t("taskCustom") : t("taskInherited")}
          </span>
        </div>
        <p className="text-[13px] leading-5 text-text-secondary">
          {locale === "vi" ? task.descVi : task.descEn}
        </p>
      </header>

      <TaskModelHeader
        t={t}
        hasProviders={hasProviders}
        provider={provider}
        model={model}
        busy={busy}
        canTest={canTest}
        onRun={() => void run()}
        onAddProvider={props.onAddProvider}
      />

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {test?.settings === settings && <TaskTestResultBanner test={test} />}

      <div className="grid grid-cols-3 border-b border-border-subtle">
        {tiers.map((k) => (
          <button
            key={k}
            aria-pressed={tier === k}
            className="rounded-t-lg px-1 py-2.5 text-[13px] font-medium text-text-secondary hover:bg-bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent aria-pressed:shadow-[inset_0_-2px_var(--accent)]"
            onClick={() => setTier(k)}
          >
            {t(("task" + k) as "taskbasic")}
            {counts[k] > 0 && (
              <span className="ml-1 rounded-md bg-bg-secondary px-1 text-[11px]">{counts[k]}</span>
            )}
          </button>
        ))}
      </div>

      <div key={revision} className="space-y-4">
        {tier === "basic" ? (
          <AiTaskBasicTab {...editor} />
        ) : tier === "advanced" ? (
          <AiTaskAdvancedTab {...editor} />
        ) : (
          <AiTaskExpertTab {...editor} />
        )}
        <Params {...editor} tier={tier} />
      </div>

      <TaskDetailFooter
        t={t}
        custom={custom}
        stats={resolved?.telemetry}
        onClone={props.clone}
        onReset={() => {
          if (confirm(t("taskConfirm"))) {
            replace({});
            setRevision((x) => x + 1);
          }
        }}
      />
    </article>
  );
}
