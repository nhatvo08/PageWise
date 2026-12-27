import type { z } from "zod";
import { makeLayer, sceneSchema, toSvg } from "@/features/artifacts/server";
import type { infographicSchema, interactiveReportSchema } from "./studio-artifact-schemas";

function escapeHtml(s: string) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function buildInfographicSvg(
  data: z.infer<typeof infographicSchema>,
  courseColor: string
) {
  const palette = [courseColor || "#2563eb", "#0e766d", "#7c3aed", "#b45309", "#be123c", "#0369a1"];
  const cardH = 264;
  const rows = Math.ceil(data.sections.length / 2);
  const height = 190 + rows * (cardH + 22);
  const layers = [
    makeLayer("rect", 24, 20, { w: 1032, h: 128, fill: "#0f172a", radius: 22 }),
    makeLayer("text", 52, 36, {
      text: data.title.slice(0, 88),
      w: 976,
      h: 52,
      size: 30,
      bold: true,
      color: "#f8fafc",
    }),
    makeLayer("text", 52, 92, {
      text: (data.subtitle || data.summary).slice(0, 140),
      w: 976,
      h: 42,
      size: 16,
      color: "#cbd5e1",
    }),
  ];

  data.sections.forEach((sec, i) => {
    const x = 24 + (i % 2) * 526;
    const y = 170 + Math.floor(i / 2) * (cardH + 22);
    const accent = palette[i % palette.length];
    layers.push(
      makeLayer("rect", x, y, { w: 506, h: cardH, fill: "#ffffff", radius: 20 }),
      makeLayer("rect", x, y, { w: 506, h: 10, fill: accent, radius: 6 }),
      makeLayer("ellipse", x + 20, y + 26, {
        w: 40,
        h: 40,
        fill: accent,
        color: "#ffffff",
        text: String(i + 1),
        align: "center",
        size: 18,
        bold: true,
      }),
      makeLayer("text", x + 74, y + 24, {
        w: sec.metric ? 290 : 410,
        h: 50,
        size: 20,
        bold: true,
        color: "#0f172a",
        text: sec.heading.slice(0, 62),
      }),
      ...(sec.metric
        ? [
            makeLayer("rect", x + 372, y + 24, { w: 114, h: 36, fill: "#f1f5f9", radius: 12 }),
            makeLayer("text", x + 376, y + 30, {
              w: 106,
              h: 26,
              size: 14,
              bold: true,
              align: "center",
              color: accent,
              text: sec.metric.slice(0, 18),
            }),
          ]
        : []),
      makeLayer("text", x + 22, y + 84, {
        w: 462,
        h: 162,
        size: 15,
        color: "#334155",
        text: `${sec.points.map((p) => `• ${p}`).join("\n")}  [${sec.cite}]`,
      })
    );
  });

  return toSvg(
    sceneSchema.parse({
      width: 1080,
      height,
      background: "#f1f5f9",
      layers,
    })
  );
}

export function buildInteractiveReportHtml(
  data: z.infer<typeof interactiveReportSchema>,
  courseColor: string
) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(courseColor) ? courseColor : "#2563eb";
  const kpiCards = data.highlights.length
    ? `<section class="kpis">${data.highlights
        .map(
          (h) =>
            `<div class="kpi"><div class="kpi-val">${escapeHtml(h.value)}</div><div class="kpi-lbl">${escapeHtml(h.label)}</div></div>`
        )
        .join("")}</section>`
    : "";
  const sectionsHtml = data.sections
    .map(
      (sec, idx) =>
        `<details class="card" ${idx < 2 ? "open" : ""}>
          <summary><span class="num">${idx + 1}</span><span class="stitle">${escapeHtml(sec.title)}</span><span class="cite">[${sec.cite}]</span>${
            sec.tag ? `<span class="tag">${escapeHtml(sec.tag)}</span>` : ""
          }</summary>
          ${sec.summary ? `<p class="lead">${escapeHtml(sec.summary)}</p>` : ""}
          <ul>${sec.points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
          ${
            sec.checkQuestion
              ? `<details class="quiz"><summary>Self-Check: ${escapeHtml(sec.checkQuestion)}</summary><p>${escapeHtml(sec.checkAnswer || "")}</p></details>`
              : ""
          }
        </details>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<style>
  body{font:15px/1.6 system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;max-width:860px;margin:0 auto;padding:24px}
  header{background:linear-gradient(135deg,#0f172a,${accent});color:#fff;padding:24px 28px;border-radius:18px;margin-bottom:18px}
  header h1{margin:0 0 8px;font-size:24px;line-height:1.25}
  header p{margin:0;opacity:.9;font-size:14px}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:18px}
  .kpi{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px}
  .kpi-val{font-size:18px;font-weight:700;color:${accent}}
  .kpi-lbl{font-size:12px;color:#64748b;margin-top:2px}
  .card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px 18px;margin:12px 0}
  .card>summary{display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:700;list-style:none}
  .num{width:24px;height:24px;border-radius:99px;background:${accent};color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0}
  .stitle{flex:1}
  .cite{font-size:12px;background:#eff6ff;color:${accent};padding:2px 8px;border-radius:99px}
  .tag{font-size:11px;background:#f1f5f9;color:#475569;padding:2px 8px;border-radius:99px}
  .lead{color:#334155;margin:10px 0 6px}
  ul{margin:8px 0 0;padding-left:20px;color:#1e293b}
  li{margin:4px 0}
  .quiz{margin-top:12px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;padding:10px 12px;font-size:13.5px}
  .quiz>summary{cursor:pointer;font-weight:600;color:${accent}}
</style>
<header><h1>${escapeHtml(data.title)}</h1><p>${escapeHtml(data.summary)}</p></header>
${kpiCards}
${sectionsHtml}
</html>`;
}
