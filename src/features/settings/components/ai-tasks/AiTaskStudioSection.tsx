"use client";
import { useState } from "react";
import { Layers, Loader2, SearchX, Settings2 } from "lucide-react";
import { searchAiTasks } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import { SaveStatusBadge } from "../SaveStatusBadge";
import type { AiTaskRoutingSectionProps } from "../AiTaskRoutingSection";
import { AiTaskMasterList, allTasks } from "./AiTaskMasterList";
import { AiTaskDetailPanel } from "./AiTaskDetailPanel";
import { AiTaskBulkDialog } from "./AiTaskBulkDialog";
import { Chain, NumberField } from "./Fields";
import { useTaskScope } from "./useTaskScope";
import { type Scope, type Entry, input, button, grid } from "./shared";

export function AiTaskStudioSection(props: AiTaskRoutingSectionProps & { focusPrompt?: boolean }) {
  const { locale, providers, appSettings, onUpdate } = props;
  const { t } = useApp();
  const [selection, select] = useState(props.focusPrompt ? "summary" : "readerChat");
  const [modal, setModal] = useState<"bulk" | "clone">();
  const [revision, refresh] = useState(0);
  const state = useTaskScope(props);
  const { scope, targetId, targets, ready, status, routing, save, inherited } = state;
  const [filter, setFilter] = useState(allTasks);
  const tasks = searchAiTasks("").filter((task) => task.scopes.includes(scope));
  const filtered = searchAiTasks(filter.query, {
    group: filter.group || undefined,
    onlyModifiedMap: filter.custom ? routing : undefined,
  }).filter((task) => task.scopes.includes(scope));
  const task = filtered.find((task) => task.id === selection) ?? filtered[0];
  const selected = task?.id ?? "";
  const value = routing[selected] ?? {};
  const replace = (v: Entry) => {
    select(selected);
    save({ ...routing, [selected]: v });
  };
  const update = (patch: Entry) => replace({ ...value, ...patch });
  const ctx = new URLSearchParams({ taskId: selected, locale });
  if (scope !== "global") ctx.set(scope + "Id", targetId);
  const variables = {
    language: locale === "vi" ? "Tiếng Việt" : "English",
    level: appSettings.learnerLevel,
    style: appSettings.explanationStyle,
    preserveTerms: appSettings.preserveEnglishTerms
      ? locale === "vi"
        ? "Giữ thuật ngữ tiếng Anh."
        : "Preserve English terminology."
      : "",
    customInstructions: appSettings.customStudyInstructions,
    input: locale === "vi" ? "Ghi chú mẫu" : "Sample note",
  };
  return (
    <div className="@container min-w-0 space-y-3 text-xs" data-ai-studio="">
      <div className="overflow-clip rounded-xl border border-border-subtle bg-bg-elevated">
        <header className="space-y-2 border-b border-border-subtle p-3 @min-[660px]:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-w-0 flex-wrap items-center gap-2 font-medium">
              {t("taskScope")}
              <select
                disabled={status === "saving"}
                className={input + " w-auto!"}
                value={scope}
                onChange={(e) => {
                  setFilter(allTasks);
                  state.selectScope(e.target.value as Scope);
                }}
              >
                <option value="global">{t("taskglobal")}</option>
                <option value="course">{t("taskcourse")}</option>
                <option value="document">{t("taskdocument")}</option>
              </select>
            </label>
            {scope !== "global" && targets.length > 0 && (
              <select
                aria-label={t(scope === "course" ? "taskcourse" : "taskdocument")}
                className={input + " flex-[1_1_150px]"}
                value={targetId}
                disabled={status === "saving"}
                onChange={(e) => state.setTargetId(e.target.value)}
              >
                {targets.map((o) => <option key={o.id} value={o.id}>{o.title || o.name || o.id}</option>)}
              </select>
            )}
            <div className="ml-auto flex items-center gap-2">
              {scope !== "global" && <span role="status"><SaveStatusBadge status={status} /></span>}
              <button className={button} disabled={!ready || !task} onClick={() => setModal("bulk")}>
                <Layers size={14} />
                {t("taskBulk")}
              </button>
            </div>
          </div>
          {scope !== "global" && ready && <p className="text-text-secondary">{t("taskScopeHint")}</p>}
          {state.error && <p role="alert" className="text-danger">{state.error}</p>}
        </header>
        {!ready && !state.error && (
          <div role="status" className="flex items-center justify-center gap-2 p-8 text-text-secondary">
            {state.loadingTargets || targetId
              ? <><Loader2 size={16} className="animate-spin" />{t("settingsLoading")}</>
              : t(scope === "course" ? "taskNoCourse" : "taskNoDocument")}
          </div>
        )}
        {ready && (
          <div className="grid min-w-0 grid-cols-1 @min-[660px]:grid-cols-[minmax(235px,31%)_minmax(0,1fr)]">
            <AiTaskMasterList {...{ selected, select, providers, routing, inherited, filter, setFilter, tasks, filtered }} />
            {task ? (
              <AiTaskDetailPanel
                key={[state.identity, selected, revision].join(":")}
                {...{ task, value, providers, replace, update, variables, status }}
                inherited={inherited[selected] ?? {}}
                onAddProvider={props.onAddProvider}
                query={ctx.toString()}
                focusPrompt={props.focusPrompt && selected === "summary"}
                clone={() => setModal("clone")}
              />
            ) : (
              <div role="status" className="flex flex-col items-center gap-2 p-8 text-center">
                <SearchX size={24} className="text-text-muted" />
                <h3 className="text-sm font-semibold">{t("taskNoMatches")}</h3>
                <p className="text-text-secondary">{t("taskNoResult")}</p>
                <button className={button} onClick={() => setFilter(allTasks)}>{t("taskClearFilters")}</button>
              </div>
            )}
          </div>
        )}
      </div>
      <details className="space-y-3 rounded-xl border border-border-subtle bg-bg-elevated p-4">
        <summary className="cursor-pointer font-medium text-text-secondary">
          <Settings2 className="mr-1.5 inline" size={14} />
          {t("taskReliability")}
        </summary>
        <p className="text-text-secondary">{t("taskGlobalOnly")}</p>
        <div className={grid}>
          <NumberField
            label={t("taskRetry")}
            max={5}
            value={appSettings.aiMaxRetries}
            onChange={(n) => onUpdate({ aiMaxRetries: n ?? 1 })}
          />
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">{t("taskTimeout")}</span>
              <label className="inline-flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={appSettings.aiRequestTimeoutSec === 0}
                  onChange={(e) =>
                    onUpdate({
                      aiRequestTimeoutSec: e.target.checked ? 0 : 60,
                    })
                  }
                  className="accent-accent cursor-pointer"
                />
                <span>{t("timeoutUnlimited")}</span>
              </label>
            </div>
            {appSettings.aiRequestTimeoutSec === 0 ? (
              <div className={`${input} text-text-secondary`}>
                ∞ {t("timeoutUnlimited")}
              </div>
            ) : (
              <input
                className={input}
                type="number"
                min={10}
                max={3600}
                step={1}
                value={appSettings.aiRequestTimeoutSec}
                onChange={(e) => {
                  const val = e.target.valueAsNumber;
                  if (Number.isFinite(val)) {
                    onUpdate({ aiRequestTimeoutSec: val <= 0 ? 0 : Math.min(3600, Math.round(val)) });
                  }
                }}
                onBlur={() => {
                  const v = appSettings.aiRequestTimeoutSec;
                  if (v > 0 && (v < 10 || v > 3600)) {
                    onUpdate({ aiRequestTimeoutSec: Math.max(10, Math.min(3600, Math.round(v))) });
                  }
                }}
              />
            )}
            <p className="text-[11px] text-text-muted">{t("timeoutUnlimitedHint")}</p>
          </div>
        </div>
        <Chain
          providers={providers}
          chain={appSettings.aiFallbackChain}
          change={(aiFallbackChain) => onUpdate({ aiFallbackChain })}
        />
      </details>
      {modal && task && (
        <AiTaskBulkDialog
          {...{ task, scope, providers, routing }}
          clone={modal === "clone"}
          close={() => setModal(undefined)}
          save={(next) => {
            save(next);
            refresh((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
