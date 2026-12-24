import { useLayoutEffect, useRef } from "react";
import { BookOpen, Database, Eye, FileText, GraduationCap, Layers, MessageSquare, Search, Sparkles, type LucideIcon } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { aiTaskGroupRegistry, type AiTaskDescriptor } from "@/core";
import type { AiTaskRoutingMap } from "../../ai-routing-types";
import type { ProviderRow } from "../../types";
import { input, taskModel } from "./shared";

const icons: Record<string, LucideIcon> = {
  "message-square": MessageSquare, "book-open": BookOpen, "graduation-cap": GraduationCap,
  sparkles: Sparkles, "file-text": FileText, eye: Eye, database: Database,
};

export interface TaskFilter {
  query: string;
  group: string;
  custom: boolean;
}
export const allTasks: TaskFilter = { query: "", group: "", custom: false };

export function AiTaskMasterList({
  selected, select, routing, inherited, providers, filter, setFilter, tasks, filtered,
}: {
  selected?: string;
  select: (id: string) => void;
  routing: AiTaskRoutingMap;
  inherited: AiTaskRoutingMap;
  providers: ProviderRow[];
  filter: TaskFilter;
  setFilter: (filter: TaskFilter) => void;
  tasks: AiTaskDescriptor[];
  filtered: AiTaskDescriptor[];
}) {
  const { t, locale } = useApp();
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const groups = aiTaskGroupRegistry.list().slice().sort((a, b) => a.order - b.order)
    .filter((g) => tasks.some((task) => task.group === g.id));
  const list = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  // Keep the edited row in view when clearing a filter, without scrolling the page.
  useLayoutEffect(() => {
    const container = list.current;
    const row = current.current;
    if (!container || !row || !container.clientHeight) return;
    const bounds = container.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    const header = row.parentElement?.querySelector("h4")?.offsetHeight ?? 0;
    if (item.top < bounds.top + header || item.bottom > bounds.bottom) {
      container.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2;
    }
  }, [selected, filter, filtered.length]);
  const customCount = tasks.filter((task) => routing[task.id]).length;
  return (
    <aside className="min-w-0 overflow-clip border-b border-border-subtle @min-[660px]:border-r @min-[660px]:border-b-0">
      <div className="@min-[660px]:sticky @min-[660px]:top-5">
        <div className="space-y-2.5 p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-[13px]">{t("taskList")} <span className="text-text-secondary tabular-nums">{filtered.length}</span></h3>
            <button
              className="rounded-md px-2 py-1 text-[11px] font-medium text-text-secondary hover:bg-bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent"
              aria-pressed={filter.custom}
              onClick={() => setFilter({ ...filter, custom: !filter.custom })}
            >
              {t("taskCustom")} · {customCount}
            </button>
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              className={input + " pl-8!"}
              aria-label={t("taskSearch")}
              placeholder={t("taskSearch")}
              value={filter.query}
              onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            />
          </div>
          <select
            aria-label={t("taskGroup")}
            className={input}
            value={filter.group}
            onChange={(e) => setFilter({ ...filter, group: e.target.value })}
          >
            <option value="">{t("taskAllGroups")}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g[label]}</option>)}
          </select>
          {filtered.length > 0 && (
            <select
              aria-label={t("taskChoose")}
              className={input + " font-medium @min-[660px]:hidden"}
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              {groups.map((g) => {
                const rows = filtered.filter((task) => task.group === g.id);
                return rows.length ? (
                  <optgroup key={g.id} label={g[label]}>
                    {rows.map((task) => (
                      <option key={task.id} value={task.id}>{routing[task.id] ? "● " : ""}{task[label]}</option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </select>
          )}
        </div>
        <div ref={list} className="relative hidden max-h-[clamp(280px,calc(100dvh-13rem),580px)] overflow-y-auto overflow-x-hidden overscroll-contain px-2 pb-2 @min-[660px]:block">
          {groups.map((g) => {
            const rows = filtered.filter((task) => task.group === g.id);
            const Icon = icons[g.icon] ?? Layers;
            return rows.length ? (
              <section key={g.id} className="mb-2">
                <h4 className="sticky top-0 z-10 flex items-center gap-2 bg-bg-elevated px-2 py-2 text-[11px] font-semibold text-text-secondary">
                  <Icon size={14} />{g[label]}
                  <span className="ml-auto tabular-nums">{rows.length}</span>
                </h4>
                {rows.map((task) => {
                  const { model } = taskModel(task, providers, { ...inherited[task.id], ...routing[task.id] });
                  return (
                    <button
                      key={task.id}
                      ref={task.id === selected ? current : undefined}
                      aria-pressed={task.id === selected}
                      onClick={() => select(task.id)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-bg-hover aria-pressed:shadow-[inset_3px_0_var(--accent)] aria-pressed:bg-accent-soft aria-pressed:text-accent"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium leading-snug">{task[label]}</span>
                        {providers.length > 0 && (
                          <span title={model} className="mt-0.5 block truncate text-[11px] text-text-secondary">
                            {model || t("taskNoModel")}
                          </span>
                        )}
                      </span>
                      {routing[task.id] && (
                        <span title={t("taskCustom")} className="size-1.5 shrink-0 rounded-full bg-accent">
                          <span className="sr-only">{t("taskCustom")}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </section>
            ) : null;
          })}
        </div>
      </div>
    </aside>
  );
}
