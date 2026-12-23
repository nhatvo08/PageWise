import { useState, useEffect, useRef } from "react";
import { apiFetch } from "@/shared/api/http-client";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseDetail, CrossDocCitation } from "../schemas";
import type { KnowledgeGraph } from "../mastery-models";
import { primary, soft } from "./NotebookDialog";
type Point = { x: number; y: number };
type Props = {
  course: CourseDetail;
  open: (a: CrossDocCitation, b?: CrossDocCitation) => void;
  ask: (q: string, ids: string[]) => void;
};
export function CourseKnowledgeGraphPanel({ course, open, ask }: Props) {
  const { t, locale } = useApp(),
    [graph, set] = useState<KnowledgeGraph | null>(null),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const [conflicts, tab] = useState(false),
    [filter, select] = useState(""),
    [active, choose] = useState(0),
    [zoom, scale] = useState(1);
  const [points, move] = useState<Record<number, Point>>({}),
    drag = useRef<number | null>(null);
  const base = "/api/courses/" + course.id + "/knowledge-graph";
  useEffect(() => {
    let live = true;
    apiFetch<{ graph: KnowledgeGraph | null }>(base)
      .then((res) => {
        if (live) set(res.graph);
      })
      .catch((e) => report(String(e)));
    return () => {
      live = false;
    };
  }, [base]);
  async function generate() {
    wait(true);
    report("");
    try {
      const res = await apiFetch<{ graph: KnowledgeGraph }>(base, { method: "POST", body: { force: true, locale } });
      set(res.graph);
      move({});
      choose(0);
      select("");
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  const nodes =
    graph?.concepts.map((c, i) => {
      const refs = c.sources.map((n) => graph.citations[n - 1]);
      const scores = refs
        .map(
          (r) =>
            course.mastery.weakSpots.find((w) => w.documentId === r.documentId && w.unitIndex === r.unitIndex)?.masteryScore ??
            course.documents.find((d) => d.id === r.documentId)?.masteryScore,
        )
        .filter((s): s is number => s != null);
      const score = scores.length ? Math.min(...scores) : null;
      return {
        ...c,
        index: i + 1,
        refs,
        visible: !filter || refs.some((r) => r.documentId === filter),
        color: score === null ? "#64748b" : score < 50 ? "#b4233b" : score < 80 ? "#a16207" : "#08705c",
        ...(points[i + 1] || { x: 100 + 200 * (i % 4), y: 70 + 115 * Math.floor(i / 4) + (i % 2) * 23 }),
      };
    }) || [];
  const height = Math.max(320, 130 + Math.ceil(nodes.length / 4) * 115);
  const selected = nodes.find((n) => n.index === active && n.visible) || nodes.find((n) => n.visible);
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={busy || !course.documents.length} onClick={generate}>
          {busy ? "…" : graph ? t("nbRebuild2") : t("nbBuild2")}
        </button>
        {graph && (
          <button className={soft} onClick={() => tab(!conflicts)}>
            {conflicts ? t("nbGraph2") : t("nbConflict2") + " (" + graph.contradictions.length + ")"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {graph &&
        (conflicts ? (
          <div>
            {!graph.contradictions.length && t("nbNoConflict2")}
            {graph.contradictions.map((v, i) => {
              const a = graph.citations[v.a - 1],
                b = graph.citations[v.b - 1];
              return (
                <article key={i} className="my-3 space-y-2 rounded-xl border border-[var(--border-subtle)] p-4">
                  <strong>{v.claim}</strong>
                  {[a, b].map((r) => (
                    <button className="block text-left text-xs" key={r.index} onClick={() => open(r)}>
                      <b>
                        {r.documentTitle} · {r.unitLabel}
                      </b>{" "}
                      “{r.snippet}”
                    </button>
                  ))}
                  <button className={primary} onClick={() => open(a, b)}>
                    {t("nbCompareTwo")}
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <>
            <p className="text-xs">{t("nbGraphHint")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <select className={soft + " max-w-60"} value={filter} onChange={(e) => select(e.target.value)}>
                <option value="">{t("nbAll")}</option>
                {course.documents.map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
              <input type="range" min={0.6} max={2.5} step={0.1} value={zoom} onChange={(e) => scale(+e.target.value)} />
              {t("nbMasteryLegend")
                .split(" · ")
                .map((v, i) => (
                  <small key={v}>
                    <span style={{ color: ["#b4233b", "#a16207", "#08705c", "#64748b"][i] }}>● </span>
                    {v}
                  </small>
                ))}
            </div>
            <div className="max-h-[42vh] overflow-auto rounded-xl bg-[var(--bg-secondary)]">
              <svg
                width={800 * zoom}
                height={height * zoom}
                viewBox={"0 0 800 " + height}
                style={{ maxWidth: "none" }}
                onPointerMove={(e) => {
                  if (!drag.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  move({
                    ...points,
                    [drag.current]: {
                      x: Math.max(84, Math.min(716, (e.clientX - rect.x) / zoom)),
                      y: Math.max(32, Math.min(height - 32, (e.clientY - rect.y) / zoom)),
                    },
                  });
                }}
                onLostPointerCapture={() => (drag.current = null)}
              >
                {graph.edges.map((e, i) => {
                  const a = nodes[e.from - 1],
                    b = nodes[e.to - 1];
                  if (!a?.visible || !b?.visible) return null;
                  return (
                    <line
                      key={i}
                      x1={a.x}
                      x2={b.x}
                      y1={a.y}
                      y2={b.y}
                      stroke={e.type === "contradicts" ? "#d9464e" : "#94a3b8"}
                      strokeWidth={2}
                    >
                      <title>{e.type}</title>
                    </line>
                  );
                })}
                {nodes
                  .filter((n) => n.visible)
                  .map((n) => (
                    <g
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") choose(n.index);
                      }}
                      className="cursor-grab touch-none"
                      key={n.index}
                      transform={"translate(" + n.x + " " + n.y + ")"}
                      onPointerDown={(e) => {
                        drag.current = n.index;
                        choose(n.index);
                        e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
                      }}
                    >
                      <title>{n.name}</title>
                      <rect
                        x={-83}
                        y={-24}
                        rx={14}
                        width={166}
                        height={48}
                        fill={n.color}
                        stroke={selected === n ? "var(--accent)" : "none"}
                        strokeWidth={4}
                      />
                      <text fontSize={12} textAnchor="middle" fill="white" y={4}>
                        {n.name.slice(0, 23)}
                      </text>
                    </g>
                  ))}
              </svg>
            </div>
            {selected && (
              <div className="space-y-2">
                <strong>{selected.name}</strong>
                <p>{selected.definition}</p>
                {graph.edges
                  .filter((e) => [e.from, e.to].includes(selected.index))
                  .map((e, i) => (
                    <p key={i} className="text-xs">
                      {nodes[e.from - 1].name} →{" "}
                      {t("nbRel").split("|")[["builds_on", "contrasts_with", "contradicts", "example_of", "requires"].indexOf(e.type)]}{" "}
                      → {nodes[e.to - 1].name}
                    </p>
                  ))}
                {selected.refs.map((r) => (
                  <button key={r.index} className={soft} onClick={() => open(r)}>
                    {r.documentTitle} · {r.unitLabel}
                  </button>
                ))}
                <button
                  className={primary}
                  onClick={() =>
                    ask(
                      "/explain-eli5 " + selected.name,
                      selected.refs.map((r) => r.documentId),
                    )
                  }
                >
                  {t("nbAskNode")}
                </button>
              </div>
            )}
          </>
        ))}
    </div>
  );
}
