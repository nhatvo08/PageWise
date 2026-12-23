import { useState, useMemo, useEffect, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { AttachmentProps } from "./AttachmentPanel";
export default function SpreadsheetViewer({ document: doc, currentUnit, onNavigate, navigationRequest, onAskTutor }: AttachmentProps) {
  const { t } = useApp();
  const [q, filter] = useState(""),
    [column, col] = useState(-1),
    [sort, order] = useState(0);
  const [selected, choose] = useState<number[]>([]),
    [page, go] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const { rows, offset } = useMemo(
    () => JSON.parse(doc.sections[currentUnit - 1].content) as { rows: string[][]; offset: number },
    [currentUnit, doc],
  );
  const width = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const visible = useMemo(() => {
    const result = rows
      .map((cells, i) => ({ cells, n: i + offset + 1 }))
      .filter((r) => r.cells.some((v, j) => (column === -1 || column === j) && v.toLowerCase().includes(q.toLowerCase())));
    if (sort)
      result.sort(
        (a, b) =>
          Math.sign(sort) *
          (a.cells[Math.abs(sort) - 1] || "").localeCompare(b.cells[Math.abs(sort) - 1] || "", undefined, { numeric: true }),
      );
    return result;
  }, [rows, q, column, sort, offset]);
  const snippet = navigationRequest?.unitIndex===currentUnit?navigationRequest.snippet || "":"";
  const hit =
    Number(snippet.match(/R(\d+) \|/)?.[1]) ||
    rows.findIndex((r) => snippet && r.some((v) => v.length > 2 && v.includes(snippet))) + offset + 1;
  useEffect(() => {
    filter("");
    col(-1);
    order(0);
    choose([]);
    go(Math.max(0, Math.floor((hit - offset - 1) / 200)));
  }, [currentUnit, navigationRequest, offset, hit]);
  useEffect(() => {
    container.current?.querySelector("tr[data-hit]")?.scrollIntoView({ block: "center" });
  }, [page, hit, visible]);
  const selection = visible
    .filter((r) => selected.includes(r.n))
    .map((r) => r.cells.join("\t"))
    .join("\n");
  return (
    <section className="flex h-full flex-col text-xs">
      <nav className="flex shrink-0 gap-1 overflow-auto p-2">
        {doc.sections.map((s) => (
          <button
            key={s.unitIndex}
            onClick={() => onNavigate(s.unitIndex)}
            className={
              "shrink-0 rounded-lg px-3 py-2 " +
              (currentUnit === s.unitIndex ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-secondary)]")
            }
          >
            {s.heading}
          </button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-2 p-2">
        <input
          className="min-w-0 flex-1 rounded border p-2"
          placeholder={t("uvSearch")}
          value={q}
          onChange={(e) => {
            filter(e.target.value);
            go(0);
          }}
        />
        <select
          value={column}
          onChange={(e) => {
            col(+e.target.value);
            go(0);
          }}
          className="max-w-32"
        >
          <option value={-1}>{t("uvAll")}</option>
          {Array.from({ length: width }, (_, i) => (
            <option key={i} value={i}>
              {i + 1} {rows[0]?.[i]}
            </option>
          ))}
        </select>
        <button disabled={!selection} onClick={() => navigator.clipboard.writeText(selection)}>
          {t("uvCopy")}
        </button>
        <button disabled={!selection} onClick={() => onAskTutor?.(selection.slice(0, 3500), currentUnit)}>
          AI
        </button>
        {visible.length > 200 && (
          <>
            <button disabled={!page} onClick={() => go(page - 1)}>
              ‹
            </button>
            {page + 1}/{Math.ceil(visible.length / 200)}
            <button disabled={(page + 1) * 200 >= visible.length} onClick={() => go(page + 1)}>
              ›
            </button>
          </>
        )}
      </div>
      <div ref={container} className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse whitespace-pre">
          <thead className="sticky top-0 bg-[var(--bg-secondary)]">
            <tr>
              <th>#</th>
              {Array.from({ length: width }, (_, i) => (
                <th key={i}>
                  <button className="w-full p-2" onClick={() => order(sort === i + 1 ? -sort : i + 1)}>
                    {i + 1} {Math.abs(sort) === i + 1 ? (sort > 0 ? "↑" : "↓") : "↕"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(page * 200, page * 200 + 200).map(({ n, cells }) => (
              <tr
                key={n}
                data-hit={hit === n || undefined}
                className={n === hit ? "bg-amber-400/30" : selected.includes(n) ? "bg-blue-400/20" : "hover:bg-black/5"}
              >
                <th>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.includes(n)}
                      onChange={() => choose(selected.includes(n) ? selected.filter((v) => v !== n) : [...selected, n])}
                    />{" "}
                    {n}
                  </label>
                </th>
                {cells.map((v, j) => (
                  <td key={j} className="border border-[var(--border-subtle)] px-3 py-2">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
