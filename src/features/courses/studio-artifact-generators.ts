import { z } from "zod";
import {
  makeLayer,
  sceneSchema,
  toSvg,
  type SlideDeckData,
  type SpreadsheetWorkbookData,
} from "@/features/artifacts/server";
import {
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import {
  repairCrossDocCitationIndex,
  type CourseGenerationContext,
} from "./course-context-builder";
import type { GenerateStudioArtifactInput } from "./schemas";
import { insertCourseStudioItem } from "./studio-service";

const slideSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1200).default(""),
  slides: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        subtitle: z.string().max(160).optional().default(""),
        layout: z.enum(["title", "content", "two_column"]).optional().default("content"),
        bullets: z.array(z.string().max(380)).min(1).max(6),
        narration: z.string().max(2200).optional().default(""),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(30),
});

const dataTableSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1400).default(""),
  columns: z.array(z.string().min(1).max(80)).min(2).max(10),
  rows: z
    .array(
      z.object({
        topic: z.string().min(1).max(140),
        cells: z.array(z.union([z.number(), z.string()])).min(1).max(10),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(30),
});

const infographicSchema = z.object({
  title: z.string().min(2).max(140),
  subtitle: z.string().max(240).optional().default(""),
  summary: z.string().max(1200).default(""),
  sections: z
    .array(
      z.object({
        heading: z.string().min(2).max(120),
        metric: z.string().max(48).optional().default(""),
        badge: z.string().max(60).optional().default(""),
        points: z.array(z.string().max(260)).min(1).max(4),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(2)
    .max(12),
});

const interactiveReportSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1600).default(""),
  highlights: z.array(z.object({ label: z.string().max(80), value: z.string().max(120) })).max(6).optional().default([]),
  sections: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        tag: z.string().max(80).optional().default(""),
        summary: z.string().max(500).optional().default(""),
        points: z.array(z.string().max(450)).min(1).max(6),
        checkQuestion: z.string().max(260).optional().default(""),
        checkAnswer: z.string().max(400).optional().default(""),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(16),
});

const timelineSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1200).default(""),
  events: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        label: z.string().max(100),
        points: z.array(z.string().max(360)).min(1).max(5),
        significance: z.string().max(320).optional().default(""),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(30),
});

function escapeHtml(s: string) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function buildInfographicSvg(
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

function buildInteractiveReportHtml(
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

export async function generateRichArtifact(
  courseId: string,
  courseColor: string,
  parsed: GenerateStudioArtifactInput,
  sourceDocIds: string[],
  ctx: CourseGenerationContext,
  cfg: ResolvedProviderConfig
) {
  if (!ctx.numberedContext) throw new ApiError(422, "No indexed evidence");
  const { kind, locale, count = 6 } = parsed;
  const model = createLanguageModelFromConfig(cfg);
  const sharedContext = [
    ctx.notebookBlock,
    ctx.tocSummary ? `COURSE TOC:\n${ctx.tocSummary}` : "",
    ctx.weakSpotsSummary ? `WEAK SPOTS TO EMPHASIZE:\n${ctx.weakSpotsSummary}` : "",
    parsed.customInstructions ? `LEARNER INSTRUCTIONS:\n${parsed.customInstructions}` : "",
    `NUMBERED EXCERPTS (cite using exact passage index 1..${ctx.registry.size}):\n${ctx.numberedContext}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const maxOut = getEffectiveMaxTokens(cfg, Math.min(12000, 2200 + count * 600));

  if (kind === "slide_deck" || kind === "slide_overview") {
    const { data } = await generateStructuredJson({
      model,
      providerType: cfg.providerType,
      providerConfig: cfg,
      schema: slideSchema,
      maxOutputTokens: maxOut,
      prompt: [
        `Create a high-craft ${count}-slide presentation deck in ${locale}.`,
        `Vary layouts meaningfully ("title", "content", "two_column") and write natural spoken narration per slide.`,
        `JSON only: {"title":"...","summary":"...","slides":[{"title":"...","subtitle":"...","layout":"content","bullets":["..."],"narration":"...","cite":1}]}`,
        sharedContext,
      ].join("\n\n"),
    });
    const rawSlides =
      Array.isArray(data.slides) && data.slides.length > 0
        ? data.slides
        : legacyItemsToSlides(data);
    const slides = rawSlides.slice(0, count).map((s) => {
      const cite = repairCrossDocCitationIndex(ctx.registry, s.cite, `${s.title} ${s.bullets.join(" ")}`);
      return { ...s, cite };
    });
    const deck: SlideDeckData = {
      theme: "academic",
      slides: slides.map((s) => ({
        title: s.title,
        subtitle: s.subtitle,
        layout: s.layout,
        bullets: s.bullets,
        body: `[${s.cite}]`,
        notes: `${s.narration || s.bullets.join(". ")} [${s.cite}]`,
      })),
    };
    const markdown =
      `${data.summary || ""}\n\n` +
      slides.map((s) => `### ${s.title} [${s.cite}]\n${s.bullets.map((b) => `- ${b}`).join("\n")}`).join("\n\n");
    return insertCourseStudioItem({
      courseId,
      kind,
      title: data.title,
      contentMarkdown: markdown,
      payload: { code: JSON.stringify(deck) },
      sourceDocIds,
      citations: ctx.registry.list(),
    });
  }

  if (kind === "data_table") {
    const { data } = await generateStructuredJson({
      model,
      providerType: cfg.providerType,
      providerConfig: cfg,
      schema: dataTableSchema,
      maxOutputTokens: maxOut,
      prompt: [
        `Create a structured cross-source comparison data table in ${locale} with ~${count} rows and clear comparison columns.`,
        `Use numbers as JSON numbers where quantitative; include spreadsheet formulas (e.g. =SUM(...)) only when mathematically justified.`,
        `JSON only: {"title":"...","summary":"...","columns":["Col1","Col2"],"rows":[{"topic":"...","cells":[...],"cite":1}]}`,
        sharedContext,
      ].join("\n\n"),
    });
    const rawRows =
      Array.isArray(data.rows) && data.rows.length > 0
        ? data.rows
        : legacyItemsToRows(data);
    const columns = Array.isArray(data.columns) && data.columns.length > 0 ? data.columns : ["Value"];
    const normalizedRows = rawRows.slice(0, count).map((r) => ({
      ...r,
      cite: repairCrossDocCitationIndex(ctx.registry, r.cite, `${r.topic} ${r.cells.join(" ")}`),
    }));
    const sheetRows = [
      [locale === "vi" ? "Chủ đề" : "Topic", ...columns, locale === "vi" ? "Nguồn" : "Source"],
      ...normalizedRows.map((r) => [
        r.topic,
        ...columns.map((_, i) => r.cells[i] ?? ""),
        `[${r.cite}]`,
      ]),
    ];
    const workbook: SpreadsheetWorkbookData = {
      sheets: [{ name: "Comparison", rows: sheetRows, freeze: true }],
    };
    const markdown = `${data.summary || ""}\n\n${sheetRows.map((r) => `| ${r.join(" | ")} |`).join("\n")}`;
    return insertCourseStudioItem({
      courseId,
      kind,
      title: data.title,
      contentMarkdown: markdown,
      payload: { code: JSON.stringify(workbook) },
      sourceDocIds,
      citations: ctx.registry.list(),
    });
  }

  if (kind === "infographic") {
    const { data } = await generateStructuredJson({
      model,
      providerType: cfg.providerType,
      providerConfig: cfg,
      schema: infographicSchema,
      maxOutputTokens: maxOut,
      prompt: [
        `Design a crisp visual infographic in ${locale} with ${Math.min(10, Math.max(4, count))} visual blocks summarizing key ideas, metrics, and takeaways across the course sources.`,
        `JSON only: {"title":"...","subtitle":"...","summary":"...","sections":[{"heading":"...","metric":"optional short stat","badge":"optional tag","points":["concise point 1","concise point 2"],"cite":1}]}`,
        sharedContext,
      ].join("\n\n"),
    });
    const rawSections =
      Array.isArray(data.sections) && data.sections.length > 0
        ? data.sections
        : legacyItemsToInfographicSections(data);
    const sections = rawSections.slice(0, Math.max(4, count)).map((s) => ({
      ...s,
      cite: repairCrossDocCitationIndex(ctx.registry, s.cite, `${s.heading} ${s.points.join(" ")}`),
    }));
    const repaired = { ...data, subtitle: data.subtitle ?? "", summary: data.summary ?? "", sections };
    const markdown =
      `${repaired.summary}\n\n` +
      sections.map((s) => `### ${s.heading} [${s.cite}]\n${s.points.map((p) => `- ${p}`).join("\n")}`).join("\n\n");
    return insertCourseStudioItem({
      courseId,
      kind,
      title: data.title,
      contentMarkdown: markdown,
      payload: { code: buildInfographicSvg(repaired, courseColor) },
      sourceDocIds,
      citations: ctx.registry.list(),
    });
  }

  if (kind === "interactive_report") {
    const { data } = await generateStructuredJson({
      model,
      providerType: cfg.providerType,
      providerConfig: cfg,
      schema: interactiveReportSchema,
      maxOutputTokens: maxOut,
      prompt: [
        `Create a rich interactive study report in ${locale} with ${count} deep-dive sections, executive highlights, and optional self-check Q&A per section.`,
        `JSON only: {"title":"...","summary":"...","highlights":[{"label":"...","value":"..."}],"sections":[{"title":"...","tag":"...","summary":"...","points":["..."],"checkQuestion":"...","checkAnswer":"...","cite":1}]}`,
        sharedContext,
      ].join("\n\n"),
    });
    const rawSections =
      Array.isArray(data.sections) && data.sections.length > 0
        ? data.sections
        : legacyItemsToReportSections(data);
    const sections = rawSections.slice(0, count).map((s) => ({
      ...s,
      cite: repairCrossDocCitationIndex(ctx.registry, s.cite, `${s.title} ${s.points.join(" ")}`),
    }));
    const repaired = {
      ...data,
      summary: data.summary ?? "",
      highlights: Array.isArray(data.highlights) ? data.highlights : [],
      sections,
    };
    const markdown =
      `${repaired.summary}\n\n` +
      sections.map((s) => `### ${s.title} [${s.cite}]\n${s.points.map((p) => `- ${p}`).join("\n")}`).join("\n\n");
    return insertCourseStudioItem({
      courseId,
      kind,
      title: data.title,
      contentMarkdown: markdown,
      payload: { code: buildInteractiveReportHtml(repaired, courseColor) },
      sourceDocIds,
      citations: ctx.registry.list(),
    });
  }

  // timeline
  const { data } = await generateStructuredJson({
    model,
    providerType: cfg.providerType,
    providerConfig: cfg,
    schema: timelineSchema,
    maxOutputTokens: maxOut,
    prompt: [
      `Create a chronological / logical progression timeline in ${locale} with ${count} milestones.`,
      `JSON only: {"title":"...","summary":"...","events":[{"title":"...","label":"date or stage","points":["..."],"significance":"...","cite":1}]}`,
      sharedContext,
    ].join("\n\n"),
  });
  const rawEvents =
    Array.isArray(data.events) && data.events.length > 0
      ? data.events
      : legacyItemsToEvents(data);
  const events = rawEvents.slice(0, count).map((ev) => ({
    ...ev,
    cite: repairCrossDocCitationIndex(ctx.registry, ev.cite, `${ev.title} ${ev.points.join(" ")}`),
  }));
  const markdown =
    `${data.summary || ""}\n\n` +
    events
      .map((ev) => `### ${ev.label}: ${ev.title} [${ev.cite}]\n${ev.points.map((p) => `- ${p}`).join("\n")}`)
      .join("\n\n");
  return insertCourseStudioItem({
    courseId,
    kind,
    title: data.title,
    contentMarkdown: markdown,
    payload: { events },
    sourceDocIds,
    citations: ctx.registry.list(),
  });
}

type LegacyItem = {
  title?: string;
  label?: string;
  points?: string[];
  narration?: string;
  cells?: Array<string | number>;
  cite?: number;
};

function extractLegacyItems(data: unknown): LegacyItem[] {
  if (data && typeof data === "object" && "items" in data && Array.isArray((data as { items: unknown }).items)) {
    return (data as { items: LegacyItem[] }).items;
  }
  return [];
}

function legacyItemsToSlides(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    title: x.title || "Slide",
    subtitle: x.label || "",
    layout: "content" as const,
    bullets: x.points?.length ? x.points : [""],
    narration: x.narration || "",
    cite: x.cite ?? 1,
  }));
}

function legacyItemsToRows(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    topic: x.title || "Item",
    cells: x.cells?.length ? x.cells : x.points ?? [],
    cite: x.cite ?? 1,
  }));
}

function legacyItemsToInfographicSections(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    heading: x.title || "Section",
    metric: "",
    badge: x.label || "",
    points: x.points?.length ? x.points : [""],
    cite: x.cite ?? 1,
  }));
}

function legacyItemsToReportSections(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    title: x.title || "Section",
    tag: x.label || "",
    summary: "",
    points: x.points?.length ? x.points : [""],
    checkQuestion: "",
    checkAnswer: "",
    cite: x.cite ?? 1,
  }));
}

function legacyItemsToEvents(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    title: x.title || "Milestone",
    label: x.label || "",
    points: x.points?.length ? x.points : [""],
    significance: "",
    cite: x.cite ?? 1,
  }));
}
