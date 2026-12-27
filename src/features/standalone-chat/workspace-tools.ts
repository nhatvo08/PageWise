import type { ToolSet } from "ai";
import {
  buildNoteTools,
  buildStudyAgentTools,
  buildWorkspaceBridgeTools,
} from "@/features/chat/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
  type WorkspaceToolPermissions,
} from "@/features/settings";
import {
  buildLibrarySearchTool,
  buildListCoursesTool,
  buildProposeBookmarkTool,
  buildProposeFlashcardsTool,
  buildProposeHighlightTool,
  buildReadDocumentExcerptTool,
} from "./workspace-toolsHelpers";

export function buildWorkspaceAgentTools(args: {
  locale: "vi" | "en";
  providerId?: string;
  permissions?: Partial<WorkspaceToolPermissions>;
  documentId?: string;
  preferredFlashcardDocumentId?: string;
}): ToolSet {
  const { locale, providerId, documentId, preferredFlashcardDocumentId } =
    args;
  const perms: WorkspaceToolPermissions = {
    ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS,
    ...(args.permissions ?? {}),
  };
  const scopedDocument = documentId
    ? getDb()
        .select({ totalUnits: schema.documents.totalUnits })
        .from(schema.documents)
        .where(eq(schema.documents.id, documentId))
        .get()
    : null;

  const defaultTargetDocId = preferredFlashcardDocumentId ?? documentId;
  const filtered: ToolSet = {};
  if (perms.library) {
    filtered.search_library_documents = buildLibrarySearchTool(locale, providerId);
    filtered.read_document_excerpt = buildReadDocumentExcerptTool(locale);
  }
  if (perms.courses) {
    filtered.list_courses = buildListCoursesTool(locale);
  }
  if (perms.proposeWrites) {
    filtered.propose_create_flashcards = buildProposeFlashcardsTool(
      locale,
      defaultTargetDocId
    );
    filtered.propose_create_bookmark = buildProposeBookmarkTool(
      locale,
      defaultTargetDocId
    );
    filtered.propose_create_highlight_note = buildProposeHighlightTool(
      locale,
      defaultTargetDocId
    );
  }

  const studyTools = perms.library
    ? buildStudyAgentTools({
        documentId: defaultTargetDocId,
        totalUnits: scopedDocument?.totalUnits,
        locale,
        allowWrites: perms.proposeWrites,
      })
    : {};

  const bridgeTools = buildWorkspaceBridgeTools({
    locale,
    providerId,
    currentDocumentId: defaultTargetDocId,
    allowLibrary: perms.library,
    allowCourses: perms.courses,
    allowWrites: perms.proposeWrites,
    allowStudioUiControl: false,
  });
  // Avoid duplicating search_library_documents under a second name in standalone
  delete bridgeTools.search_workspace_library;

  return {
    ...filtered,
    ...studyTools,
    ...bridgeTools,
    ...buildNoteTools({
      locale,
      read: perms.notes,
      write: perms.proposeWrites,
      library: perms.library,
      documentId,
      totalUnits: scopedDocument?.totalUnits,
    }),
  };
}
