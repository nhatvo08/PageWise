import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  formatTocOutline,
  hybridRetrieve,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import type { WorkspaceRefItem } from "./types";

export async function buildWorkspaceContextBlock(args: {
  refs: WorkspaceRefItem[];
  query: string;
  locale: "vi" | "en";
  providerId?: string;
  charBudget?: number;
}): Promise<string> {
  if (!args.refs.length) return "";

  const db = getDb();
  const blocks: string[] = [];
  const seen = new Set<string>();
  const budget = args.charBudget ?? 24_000;

  for (const ref of args.refs) {
    const key = `${ref.kind}:${ref.id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (ref.kind === "document") {
      const doc = db
        .select()
        .from(schema.documents)
        .where(eq(schema.documents.id, ref.id))
        .get();
      if (!doc) continue;

      const tocOutline = formatTocOutline(doc.tocJson, 16, args.locale);
      const chunks = await hybridRetrieve(doc.id, args.query, 4, {
        expandNeighbors: true,
        maxWithNeighbors: 6,
        providerId: args.providerId,
      });
      const excerptText = chunks
        .map(
          (c) =>
            `[${c.unitLabel}${c.heading ? ` · ${c.heading}` : ""}]\n${c.content}`
        )
        .join("\n\n");

      blocks.push(
        `=== [DOCUMENT: "${doc.title}"${doc.author ? ` by ${doc.author}` : ""} | id=${doc.id}] ===` +
          (tocOutline ? `\nOutline:\n${tocOutline}` : "") +
          (excerptText ? `\nRelevant Excerpts:\n${excerptText}` : "")
      );
    } else if (ref.kind === "note") {
      const note = db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.id, ref.id))
        .get();
      if (!note) continue;
      blocks.push(
        `=== [NOTE: "${note.title || "Untitled"}" | id=${note.id}] ===\n${note.content.slice(0, 6000)}`
      );
    } else if (ref.kind === "course") {
      const course = db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.id, ref.id))
        .get();
      if (!course) continue;

      const courseDocs = db
        .select({
          documentId: schema.courseDocuments.documentId,
          title: schema.documents.title,
        })
        .from(schema.courseDocuments)
        .innerJoin(
          schema.documents,
          eq(schema.courseDocuments.documentId, schema.documents.id)
        )
        .where(eq(schema.courseDocuments.courseId, course.id))
        .orderBy(desc(schema.courseDocuments.addedAt))
        .limit(8)
        .all();

      const docList = courseDocs.map((d) => `- ${d.title} (id=${d.documentId})`).join("\n");
      blocks.push(
        `=== [COURSE: "${course.title}" | id=${course.id}] ===` +
          (course.description ? `\nDescription: ${course.description}` : "") +
          (docList ? `\nSources:\n${docList}` : "")
      );
    }
  }

  if (blocks.length === 0) return "";
  const joined = truncateByBudget(blocks.join("\n\n"), budget);
  return args.locale === "vi"
    ? `NGỮ CẢNH ĐÍNH KÈM TỪ KHO TRI THỨC PAGEWISE (@mentions / Dự án):\n${joined}`
    : `ATTACHED PAGEWISE WORKSPACE CONTEXT (@mentions / Project):\n${joined}`;
}
