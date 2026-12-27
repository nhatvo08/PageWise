import { resolveSetting, parseKnowledgeWorkspaceSettings } from "@/features/settings/server";
import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import {
  normalizeCompletedUnits,
  parseLearningMode,
} from "@/lib/learning/retention";
import { SplitPaneWorkspace } from "@/components/layout/SplitPaneWorkspace";
import type {
  BookmarkItem,
  DocumentDetail,
  DocumentOcrStatus,
  HighlightColor,
  HighlightItem,
  NoteItem,
} from "@/components/viewer/types";
import type {
  RenderedSection,
  SupportedFileType,
  TocItem,
} from "@/lib/adapters/types";

export const dynamic = "force-dynamic";

export default async function ReaderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ unit?: string; tab?: string; noteId?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = getDb();

  const row = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  if (!row) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertCircle className="h-9 w-9" style={{ color: "var(--danger)" }} />
        <p className="text-sm font-medium">Không tìm thấy tài liệu</p>
        <Link
          href="/library"
          className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại Thư viện</span>
        </Link>
      </div>
    );
  }

  db.update(schema.documents)
    .set({ lastOpenedAt: Date.now() })
    .where(eq(schema.documents.id, id))
    .run();

  const rawSections = safeJsonParse<RenderedSection[]>(row.renderedJson, []);
  const slimSections: RenderedSection[] = rawSections.map((s) => ({
    unitIndex: s.unitIndex,
    unitLabel: s.unitLabel,
    heading: s.heading,
    content: s.content,
    notes: s.notes,
    plainText: "",
  }));

  const doc: DocumentDetail = {
    id: row.id,
    title: row.title,
    author: row.author || "",
    fileType: row.fileType as SupportedFileType,
    fileName: row.fileName,
    mediaMeta: safeJsonParse(row.mediaMetaJson, {}),
    fileSize: row.fileSize,
    sourceUrl: row.sourceUrl,
    totalUnits: row.totalUnits,
    currentUnit: row.currentUnit,
    readingProgress: row.readingProgress,
    completedUnits: normalizeCompletedUnits(
      safeJsonParse<number[]>(row.completedUnitsJson, []),
      row.totalUnits
    ),
    learningMode: parseLearningMode(row.learningMode),
    toc: safeJsonParse<TocItem[]>(row.tocJson, []),
    sections: slimSections,
    tags: safeJsonParse<string[]>(row.tagsJson, []),
    folder: row.folder,
    ocrStatus: (row.ocrStatus || "none") as DocumentOcrStatus,
    scannedPages: safeJsonParse<number[]>(row.scannedPagesJson, []),
    createdAt: row.createdAt,
    lastOpenedAt: row.lastOpenedAt,
  };

  const highlightRows = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, id))
    .orderBy(desc(schema.highlights.createdAt))
    .all();

  const initialHighlights: HighlightItem[] = highlightRows.map((h) => ({
    ...h,
    color: h.color as HighlightColor,
  }));

  const noteRows = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.documentId, id))
    .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
    .all();

  const initialNotes: NoteItem[] = noteRows.map((n) =>
    serializeNoteRow(n, row.title)
  );

  const initialBookmarks: BookmarkItem[] = db
    .select()
    .from(schema.bookmarks)
    .where(eq(schema.bookmarks.documentId, id))
    .orderBy(asc(schema.bookmarks.unitIndex), desc(schema.bookmarks.createdAt))
    .all();

  const requestedUnit = sp.unit ? parseInt(sp.unit, 10) : NaN;
  const initialUnit =
    !Number.isNaN(requestedUnit) &&
    requestedUnit >= 1 &&
    requestedUnit <= doc.totalUnits
      ? requestedUnit
      : undefined;

  const validTabs = ["chat", "notes", "flashcards", "quiz", "mindmap", "coach"] as const;
  const initialTab = validTabs.includes(
    sp.tab as (typeof validTabs)[number]
  )
    ? (sp.tab as (typeof validTabs)[number])
    : undefined;

  return (
    <SplitPaneWorkspace
      key={doc.id}
      readerPreferences={parseKnowledgeWorkspaceSettings(resolveSetting("knowledgeWorkspaceSettings", { documentId: id }).value)}
      initialDocument={doc}
      initialHighlights={initialHighlights}
      initialNotes={initialNotes}
      initialBookmarks={initialBookmarks}
      initialUnit={initialUnit}
      initialTab={initialTab}
      initialOpenNoteId={sp.noteId || null}
    />
  );
}
