import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { TocItem } from "@/lib/adapters/types";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  getStratifiedDocumentChunks,
  hybridRetrieveAcrossDocs,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { safeJsonParse } from "@/lib/utils";
import { CourseCitationRegistry } from "./course-citation-registry";
import { notebookInstructions } from "./course-commands";
import type { CourseDetail, CrossDocCitation } from "./schemas";

export interface BuildCourseGenerationContextOptions {
  course: CourseDetail;
  targetDocIds: string[];
  providerCfg: ResolvedProviderConfig;
  focusQuery?: string;
  includeWeakSpots?: boolean;
  maxBudgetChars?: number;
  unitRange?: [number, number];
}

export interface CourseGenerationContext {
  registry: CourseCitationRegistry;
  citations: CrossDocCitation[];
  docCatalog: string;
  tocSummary: string;
  weakSpotsSummary: string;
  notebookBlock: string;
  numberedContext: string;
  rawSources: Array<{ docId: string; unit: number }>;
}

/**
 * Intent-aware multi-source context builder shared across Course Studio,
 * Rich Artifacts, Exam, Flashcards, Audio, and Knowledge Graph generators.
 * Combines:
 * 1. Compact TOC map across all selected sources
 * 2. Intent-aware hybrid retrieval when customInstructions/focusQuery is provided
 * 3. Learner weak-spot chunks
 * 4. Balanced stratified coverage across all selected documents
 * 5. Dynamic budget scaled to the active model's context window
 */
export async function buildCourseGenerationContext(
  opts: BuildCourseGenerationContextOptions
): Promise<CourseGenerationContext> {
  const {
    course,
    targetDocIds,
    providerCfg,
    focusQuery = "",
    includeWeakSpots = true,
    unitRange,
  } = opts;

  const targetDocs = course.documents.filter((d) => targetDocIds.includes(d.id));
  const registry = new CourseCitationRegistry(targetDocs);
  const numberedParts: string[] = [];
  const rawSources: Array<{ docId: string; unit: number }> = [];

  const addPassage = (
    docId: string,
    unitIndex: number,
    unitLabel: string,
    heading: string,
    content: string,
    query?: string,
    tag?: string
  ) => {
    const cite = registry.register({
      documentId: docId,
      unitIndex,
      unitLabel,
      heading,
      content,
      query,
    });
    if (!cite) return;
    rawSources.push({ docId, unit: unitIndex });
    const headerPrefix = tag ? `[${tag}] ` : "";
    numberedParts.push(
      `${headerPrefix}${registry.formatPassage(cite, content, 2600)}`
    );
  };

  // 1. Compact TOC Map
  const db = getDb();
  const tocLines: string[] = [];
  const maxTocPerDoc = Math.max(4, Math.floor(32 / Math.max(1, targetDocs.length)));
  for (const doc of targetDocs) {
    const row = db
      .select({ tocJson: schema.documents.tocJson })
      .from(schema.documents)
      .where(eq(schema.documents.id, doc.id))
      .get();
    const toc = safeJsonParse<TocItem[]>(row?.tocJson, []);
    if (toc.length > 0) {
      const entries = toc
        .slice(0, maxTocPerDoc)
        .map((t) => `${t.title} (u${t.unitIndex})`)
        .join(" | ");
      tocLines.push(`- "${doc.title}": ${entries}`);
    }
  }

  // 2. Intent-aware retrieval when the learner gave focus instructions
  if (!unitRange && focusQuery.trim().length >= 3) {
    const intentHits = await hybridRetrieveAcrossDocs(
      targetDocIds,
      focusQuery.trim(),
      Math.min(12, Math.max(6, targetDocs.length * 2)),
      {
        enableRerank: false,
        maxPerDocument: 3,
        courseId: course.id,
      }
    ).catch(() => []);
    for (const c of intentHits) {
      const docId = c.documentId || (targetDocIds.length === 1 ? targetDocIds[0] : "");
      addPassage(docId, c.unitIndex, c.unitLabel, c.heading, c.content, focusQuery, "FOCUS");
    }
  }

  // 3. Learner weak spots
  const courseWeakSpots = course.mastery.weakSpots.filter((w) =>
    targetDocIds.includes(w.documentId)
  );
  if (!unitRange && includeWeakSpots && courseWeakSpots.length > 0) {
    for (const ws of courseWeakSpots.slice(0, 4)) {
      const chunks = getChunksForUnit(ws.documentId, ws.unitIndex).slice(0, 2);
      for (const c of chunks) {
        addPassage(
          ws.documentId,
          c.unitIndex,
          c.unitLabel,
          c.heading,
          c.content,
          ws.missedTopics.join(" "),
          "WEAK SPOT"
        );
      }
    }
  }

  // 4. Stratified coverage across all selected documents (or explicit unitRange)
  const perDoc = Math.max(2, Math.min(5, Math.ceil(16 / Math.max(1, targetDocs.length))));
  for (const doc of targetDocs) {
    if (unitRange) {
      const [start, end] = unitRange;
      const sampleSize = Math.min(10, Math.max(1, end - start + 1));
      for (let i = 0; i < sampleSize; i++) {
        const unit = start + Math.floor((i * (end - start)) / Math.max(1, sampleSize - 1));
        const chunks = getChunksForUnit(doc.id, unit).slice(0, 2);
        for (const c of chunks) {
          addPassage(doc.id, c.unitIndex, c.unitLabel, c.heading, c.content);
        }
      }
    } else {
      const sampled = getStratifiedDocumentChunks(doc.id, perDoc);
      for (const c of sampled) {
        addPassage(doc.id, c.unitIndex, c.unitLabel, c.heading, c.content);
      }
    }
  }

  const dynamicBudget =
    opts.maxBudgetChars ??
    Math.min(
      44_000,
      Math.max(24_000, Math.floor((providerCfg.options?.contextWindow ?? 64_000) * 0.5))
    );
  const numberedContext = truncateByBudget(numberedParts.join("\n\n"), dynamicBudget);

  const docCatalog = targetDocs
    .map(
      (d) =>
        `- [docId=${d.id}] "${d.title}" (${d.role}, ${d.totalUnits} units${
          d.groupName ? `, group: ${d.groupName}` : ""
        })`
    )
    .join("\n");

  const weakSpotsSummary = courseWeakSpots
    .slice(0, 5)
    .map(
      (w) =>
        `- ${w.documentTitle} · ${w.unitLabel}${
          w.missedTopics.length ? ` (${w.missedTopics.slice(0, 3).join(", ")})` : ""
        }`
    )
    .join("\n");

  return {
    registry,
    citations: registry.list(),
    docCatalog,
    tocSummary: tocLines.join("\n"),
    weakSpotsSummary,
    notebookBlock: notebookInstructions(course.notebookConfig),
    numberedContext,
    rawSources,
  };
}

export function repairCrossDocCitationIndex(
  registry: CourseCitationRegistry,
  rawIndex: number | null | undefined,
  claimText = ""
): number {
  return registry.repairIndex(rawIndex, claimText) ?? 1;
}

export function compactCitationsForContext(
  citations: CrossDocCitation[],
  numberedContext: string
): CrossDocCitation[] {
  const used = citations.filter((c) =>
    numberedContext.includes(`--- [${c.index}] Doc:`)
  );
  return used.length > 0 ? used : citations;
}
