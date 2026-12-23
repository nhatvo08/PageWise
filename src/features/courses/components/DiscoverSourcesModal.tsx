"use client";
import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import type { Candidate } from "../discovery-service";
import { NotebookDialog, primary, soft } from "./NotebookDialog";
export function DiscoverSourcesModal({
  courseId,
  title,
  close,
  added,
}: {
  courseId: string;
  title: string;
  close: () => void;
  added: (ids: string[]) => void;
}) {
  const { t, locale } = useApp(),
    [query, set] = useState(""),
    [channel, filter] = useState("all"),
    [items, list] = useState<Candidate[]>([]),
    [selected, pick] = useState<string[]>([]),
    [busy, wait] = useState(false),
    [error, report] = useState(""),
    [status, update] = useState<Record<string, string>>({});
  const url = "/api/courses/" + courseId + "/discover";
  async function search(q: string) {
    wait(true);
    set(q);
    report("");
    pick([]);
    list([]);
    update({});
    try {
      const res = await apiFetch<{ items: Candidate[]; failed: string[] }>(url, {
        method: "POST",
        body: { action: "search", query: q, channel },
      });
      list(res.items);
      report([!res.items.length ? t("nbNothing") : "", res.failed.join(", ")].filter(Boolean).join(" · "));
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  async function attach() {
    wait(true);
    const ids: string[] = [];
    for (const link of selected) {
      update((prev) => ({ ...prev, [link]: "…" }));
      try {
        const {
          results: [res],
        } = await apiFetch<{ results: { id?: string; error?: string }[] }>(url, {
          method: "POST",
          body: { action: "import", urls: [link], locale },
        });
        if (res.id) {
          ids.push(res.id);
          pick((prev) => prev.filter((v) => v !== link));
        }
        update((prev) => ({ ...prev, [link]: res.error || "✓" }));
      } catch (e) {
        update((prev) => ({ ...prev, [link]: String(e) }));
      }
    }
    added(ids);
    wait(false);
  }
  return (
    <NotebookDialog title={t("nbDiscover")} close={close}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search(query);
        }}
      >
        <input required className="min-w-0 flex-1" placeholder={t("nbTopic")} value={query} onChange={(e) => set(e.target.value)} />
        <button className={primary} disabled={busy}>
          {t("nbRunSearch")}
        </button>
      </form>
      <div className="flex gap-2">
        <select value={channel} onChange={(e) => filter(e.target.value)}>
          {Object.entries({ all: t("nbAll"), academic: t("nbAcademic"), wiki: "Wikipedia", youtube: "YouTube", web: "Web" }).map(
            ([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ),
          )}
        </select>
        <button disabled={busy} className={soft} onClick={() => search(title)}>
          {t("nbSuggest")}
        </button>
      </div>
      {error && <p role="status">{error}</p>}
      <div className="max-h-[42vh] overflow-auto">
        {items.map((item) => (
          <label key={item.url} className="flex items-start gap-3 border-b border-[var(--border-subtle)] py-3">
            <input
              type="checkbox"
              disabled={busy || status[item.url] === "✓"}
              checked={selected.includes(item.url)}
              onChange={(e) => pick(e.target.checked ? [...selected, item.url] : selected.filter((v) => v !== item.url))}
            />
            <span>
              <a href={item.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
                {item.title} ↗
              </a>
              <small className="block text-[var(--accent)]">
                {item.source} · {item.type} {status[item.url]}
              </small>
              <span className="line-clamp-3 text-xs">{item.summary}</span>
            </span>
          </label>
        ))}
      </div>
      <button disabled={!selected.length || busy} className={primary} onClick={attach}>
        {busy ? t("nbLoadingNow") : t("nbImport") + " (" + selected.length + ")"}
      </button>
    </NotebookDialog>
  );
}
