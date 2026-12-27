import type {
  SlideDeckData,
  SpreadsheetWorkbookData,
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
import {
  buildInfographicSvg,
  buildInteractiveReportHtml,
} from "./studio-artifact-generatorsHelpers";
import {
  dataTableSchema,
  infographicSchema,
  interactiveReportSchema,
  legacyItemsToEvents,
  legacyItemsToInfographicSections,
  legacyItemsToReportSections,
  legacyItemsToRows,
  legacyItemsToSlides,
  slideSchema,
  timelineSchema,
} from "./studio-artifact-schemas";
import { insertCourseStudioItem } from "./studio-service";

interface RichArtifactGenContext {
  courseId: string;
  courseColor: string;
  kind: GenerateStudioArtifactInput["kind"];
  locale: GenerateStudioArtifactInput["locale"];
  count: number;
  sourceDocIds: string[];
  ctx: CourseGenerationContext;
  cfg: ResolvedProviderConfig;
  model: ReturnType<typeof createLanguageModelFromConfig>;
  sharedContext: string;
  maxOut: number;
}

async function generateSlideDeckArtifact(g: RichArtifactGenContext) {
  const { data } = await generateStructuredJson({
    model: g.model,
    providerType: g.cfg.providerType,
    providerConfig: g.cfg,
    schema: slideSchema,
    maxOutputTokens: g.maxOut,
    prompt: [
      `Create a high-craft ${g.count}-slide presentation deck in ${g.locale}.`,
      `Vary layouts meaningfully ("title", "content", "two_column") and write natural spoken narration per slide.`,
      `JSON only: {"title":"...","summary":"...","slides":[{"title":"...","subtitle":"...","layout":"content","bullets":["..."],"narration":"...","cite":1}]}`,
      g.sharedContext,
    ].join("\n\n"),
  });
  const rawSlides =
    Array.isArray(data.slides) && data.slides.length > 0
      ? data.slides
      : legacyItemsToSlides(data);
  const slides = rawSlides.slice(0, g.count).map((s) => ({
    ...s,
    cite: repairCrossDocCitationIndex(g.ctx.registry, s.cite, `${s.title} ${s.bullets.join(" ")}`),
  }));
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
    courseId: g.courseId,
    kind: g.kind,
    title: data.title,
    contentMarkdown: markdown,
    payload: { code: JSON.stringify(deck) },
    sourceDocIds: g.sourceDocIds,
    citations: g.ctx.registry.list(),
  });
}

async function generateDataTableArtifact(g: RichArtifactGenContext) {
  const { data } = await generateStructuredJson({
    model: g.model,
    providerType: g.cfg.providerType,
    providerConfig: g.cfg,
    schema: dataTableSchema,
    maxOutputTokens: g.maxOut,
    prompt: [
      `Create a structured cross-source comparison data table in ${g.locale} with ~${g.count} rows and clear comparison columns.`,
      `Use numbers as JSON numbers where quantitative; include spreadsheet formulas (e.g. =SUM(...)) only when mathematically justified.`,
      `JSON only: {"title":"...","summary":"...","columns":["Col1","Col2"],"rows":[{"topic":"...","cells":[...],"cite":1}]}`,
      g.sharedContext,
    ].join("\n\n"),
  });
  const rawRows =
    Array.isArray(data.rows) && data.rows.length > 0
      ? data.rows
      : legacyItemsToRows(data);
  const columns = Array.isArray(data.columns) && data.columns.length > 0 ? data.columns : ["Value"];
  const normalizedRows = rawRows.slice(0, g.count).map((r) => ({
    ...r,
    cite: repairCrossDocCitationIndex(g.ctx.registry, r.cite, `${r.topic} ${r.cells.join(" ")}`),
  }));
  const sheetRows = [
    [g.locale === "vi" ? "Chủ đề" : "Topic", ...columns, g.locale === "vi" ? "Nguồn" : "Source"],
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
    courseId: g.courseId,
    kind: g.kind,
    title: data.title,
    contentMarkdown: markdown,
    payload: { code: JSON.stringify(workbook) },
    sourceDocIds: g.sourceDocIds,
    citations: g.ctx.registry.list(),
  });
}

async function generateInfographicArtifact(g: RichArtifactGenContext) {
  const { data } = await generateStructuredJson({
    model: g.model,
    providerType: g.cfg.providerType,
    providerConfig: g.cfg,
    schema: infographicSchema,
    maxOutputTokens: g.maxOut,
    prompt: [
      `Design a crisp visual infographic in ${g.locale} with ${Math.min(10, Math.max(4, g.count))} visual blocks summarizing key ideas, metrics, and takeaways across the course sources.`,
      `JSON only: {"title":"...","subtitle":"...","summary":"...","sections":[{"heading":"...","metric":"optional short stat","badge":"optional tag","points":["concise point 1","concise point 2"],"cite":1}]}`,
      g.sharedContext,
    ].join("\n\n"),
  });
  const rawSections =
    Array.isArray(data.sections) && data.sections.length > 0
      ? data.sections
      : legacyItemsToInfographicSections(data);
  const sections = rawSections.slice(0, Math.max(4, g.count)).map((s) => ({
    ...s,
    cite: repairCrossDocCitationIndex(g.ctx.registry, s.cite, `${s.heading} ${s.points.join(" ")}`),
  }));
  const repaired = { ...data, subtitle: data.subtitle ?? "", summary: data.summary ?? "", sections };
  const markdown =
    `${repaired.summary}\n\n` +
    sections.map((s) => `### ${s.heading} [${s.cite}]\n${s.points.map((p) => `- ${p}`).join("\n")}`).join("\n\n");
  return insertCourseStudioItem({
    courseId: g.courseId,
    kind: g.kind,
    title: data.title,
    contentMarkdown: markdown,
    payload: { code: buildInfographicSvg(repaired, g.courseColor) },
    sourceDocIds: g.sourceDocIds,
    citations: g.ctx.registry.list(),
  });
}

async function generateInteractiveReportArtifact(g: RichArtifactGenContext) {
  const { data } = await generateStructuredJson({
    model: g.model,
    providerType: g.cfg.providerType,
    providerConfig: g.cfg,
    schema: interactiveReportSchema,
    maxOutputTokens: g.maxOut,
    prompt: [
      `Create a rich interactive study report in ${g.locale} with ${g.count} deep-dive sections, executive highlights, and optional self-check Q&A per section.`,
      `JSON only: {"title":"...","summary":"...","highlights":[{"label":"...","value":"..."}],"sections":[{"title":"...","tag":"...","summary":"...","points":["..."],"checkQuestion":"...","checkAnswer":"...","cite":1}]}`,
      g.sharedContext,
    ].join("\n\n"),
  });
  const rawSections =
    Array.isArray(data.sections) && data.sections.length > 0
      ? data.sections
      : legacyItemsToReportSections(data);
  const sections = rawSections.slice(0, g.count).map((s) => ({
    ...s,
    cite: repairCrossDocCitationIndex(g.ctx.registry, s.cite, `${s.title} ${s.points.join(" ")}`),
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
    courseId: g.courseId,
    kind: g.kind,
    title: data.title,
    contentMarkdown: markdown,
    payload: { code: buildInteractiveReportHtml(repaired, g.courseColor) },
    sourceDocIds: g.sourceDocIds,
    citations: g.ctx.registry.list(),
  });
}

async function generateTimelineArtifact(g: RichArtifactGenContext) {
  const { data } = await generateStructuredJson({
    model: g.model,
    providerType: g.cfg.providerType,
    providerConfig: g.cfg,
    schema: timelineSchema,
    maxOutputTokens: g.maxOut,
    prompt: [
      `Create a chronological / logical progression timeline in ${g.locale} with ${g.count} milestones.`,
      `JSON only: {"title":"...","summary":"...","events":[{"title":"...","label":"date or stage","points":["..."],"significance":"...","cite":1}]}`,
      g.sharedContext,
    ].join("\n\n"),
  });
  const rawEvents =
    Array.isArray(data.events) && data.events.length > 0
      ? data.events
      : legacyItemsToEvents(data);
  const events = rawEvents.slice(0, g.count).map((ev) => ({
    ...ev,
    cite: repairCrossDocCitationIndex(g.ctx.registry, ev.cite, `${ev.title} ${ev.points.join(" ")}`),
  }));
  const markdown =
    `${data.summary || ""}\n\n` +
    events
      .map((ev) => `### ${ev.label}: ${ev.title} [${ev.cite}]\n${ev.points.map((p) => `- ${p}`).join("\n")}`)
      .join("\n\n");
  return insertCourseStudioItem({
    courseId: g.courseId,
    kind: g.kind,
    title: data.title,
    contentMarkdown: markdown,
    payload: { events },
    sourceDocIds: g.sourceDocIds,
    citations: g.ctx.registry.list(),
  });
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
  const genCtx: RichArtifactGenContext = {
    courseId,
    courseColor,
    kind,
    locale,
    count,
    sourceDocIds,
    ctx,
    cfg,
    model,
    sharedContext,
    maxOut,
  };

  if (kind === "slide_deck" || kind === "slide_overview") return generateSlideDeckArtifact(genCtx);
  if (kind === "data_table") return generateDataTableArtifact(genCtx);
  if (kind === "infographic") return generateInfographicArtifact(genCtx);
  if (kind === "interactive_report") return generateInteractiveReportArtifact(genCtx);
  return generateTimelineArtifact(genCtx);
}
