import type { ToolSet } from "ai";
import type { CourseCitationRegistry } from "./course-citation-registry";
import { buildCourseReadTools } from "./course-agent-toolsHelpers";
import { buildCourseProposalTools } from "./course-proposal-tools";
import { buildCourseStudioUiTools } from "./course-studio-ui-tools";
import type { CourseDetail } from "./schemas";

export interface BuildCourseAgentToolsOptions {
  course: CourseDetail;
  targetDocIds: string[];
  citationRegistry: CourseCitationRegistry;
  locale: "vi" | "en";
  providerId?: string;
  allowWrites?: boolean;
}

/**
 * Course-native agent toolbelt: multi-source outlines, semantic/exact search,
 * consecutive unit reading, cross-source comparison, mastery/studio inspection,
 * smooth Stage/Studio UI navigation, and 1-click Course Action Card proposals.
 */
export function buildCourseAgentTools(opts: BuildCourseAgentToolsOptions): ToolSet {
  const { course, targetDocIds, citationRegistry, locale, providerId, allowWrites = true } = opts;
  const isVi = locale === "vi";
  const targetDocSet = new Set(targetDocIds);
  const targetDocs = course.documents.filter((d) => targetDocSet.has(d.id));
  const docTitleMap = new Map(targetDocs.map((d) => [d.id, d.title]));

  const tools: ToolSet = {
    ...buildCourseReadTools({
      course,
      targetDocIds,
      targetDocSet,
      targetDocs,
      docTitleMap,
      citationRegistry,
      isVi,
      providerId,
    }),
    ...buildCourseStudioUiTools({
      courseId: course.id,
      targetDocSet,
      docTitleMap,
      isVi,
    }),
  };

  if (allowWrites) {
    Object.assign(
      tools,
      buildCourseProposalTools({
        course,
        targetDocIds,
        targetDocSet,
        docTitleMap,
        citationRegistry,
        isVi,
      })
    );
  }

  return tools;
}
