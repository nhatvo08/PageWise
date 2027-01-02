export {
  courseDocRoleSchema,
  courseStudioKindSchema,
  createCourseSchema,
  updateCourseSchema,
  setCourseDocumentsSchema,
  courseChatRequestSchema,
  courseExamRequestSchema,
  examSubmissionSchema,
  createCourseChatSessionSchema,
  updateCourseChatSessionSchema,
  switchCourseBranchSchema,
  courseOverviewRequestSchema,
  courseSourceGuideRequestSchema,
  attachCourseSourceSchema,
  createCourseStudioNoteSchema,
  updateCourseStudioItemSchema,
  studioGeneratableKindSchema,
  generateStudioArtifactSchema,
  courseFlashcardDraftSchema,
  courseFlashcardsRequestSchema,
  audioOverviewLengthSchema,
  generateCourseAudioSchema,
  type CourseDocRole,
  type CourseStudioItemKind,
  type StudioGeneratableKind,
  type AudioOverviewLength,
  type AudioDialogueTurn,
  type AudioOverviewPayload,
  type GenerateCourseAudioInput,
  type CreateCourseInput,
  type UpdateCourseInput,
  type SetCourseDocumentsInput,
  type CourseChatRequestInput,
  type CourseExamRequestInput,
  type CreateCourseChatSessionInput,
  type UpdateCourseChatSessionInput,
  type CourseOverviewRequestInput,
  type CourseSourceGuideRequestInput,
  type AttachCourseSourceInput,
  type CreateCourseStudioNoteInput,
  type UpdateCourseStudioItemInput,
  type GenerateStudioArtifactInput,
  type CourseFlashcardDraft,
  type CourseFlashcardsRequestInput,
  type CrossDocCitation,
  type CourseOverview,
  type CourseSourceGuide,
  type CourseSourcePassagePreview,
  type CourseListItem,
  type CourseDocumentItem,
  type CourseWeakSpotItem,
  type CourseDetail,
  type CourseChatMessage,
  type CourseChatSessionSummary,
  type CourseChatSessionDetail,
  type CourseStudioItem,
  type CourseExamQuestion,
  type CourseExamResult,
  type RelatedConceptHit,
} from "./schemas";
export {
  listCourses,
  getCourseDetail,
  createCourse,
  updateCourse,
  setCourseDocuments,
  deleteCourse,
} from "./service";
export {
  streamCourseChatReply,
  generateCourseExam,
  findRelatedConceptsAcrossDocs,
} from "./rag-service";
export {
  listExamSessions,
  startExamSession,
  submitExamSession,
} from "./exam-service";
export {
  listCourseChatSessions,
  getCourseChatSession,
  createCourseChatSession,
  updateCourseChatSession,
  deleteCourseChatSession,
  switchCourseActiveBranch,
  saveCourseChatMessage,
} from "./chat-session-service";
export { CourseCitationRegistry } from "./course-citation-registry";
export { buildCourseAgentTools } from "./course-agent-tools";
export {
  buildCourseGenerationContext,
  repairCrossDocCitationIndex,
} from "./course-context-builder";
export {
  computeDocsSignature,
  attachDocumentToCourse,
  attachOrIngestCourseSource,
  getSourcePassagePreview,
  generateSourceGuide,
  generateCourseOverview,
} from "./source-service";
export {
  listCourseStudioItems,
  getCourseStudioItem,
  insertCourseStudioItem,
  createCourseStudioNote,
  updateCourseStudioItem,
  deleteCourseStudioItem,
  convertStudioItemToSource,
  exportStudioItemToVaultNotes,
} from "./studio-service";
export { generateStudioArtifact } from "./studio-generate-service";
export { ensureStudioPluginsRegistered } from "./register-plugins";
export {
  previewCourseFlashcards,
  commitCourseFlashcards,
} from "./flashcards-service";
export {
  generateCourseAudioOverview,
  synthesizeHybridTts,
  resolveCourseAudioFile,
} from "./audio-service";
export {discoveryInput,runDiscovery,discoverSources} from "./discovery-service";
export {research, researchStream, researchSchema} from "./deep-research-service";

export {askHostSchema,askHosts,narrateSlide} from "./audio-interactive-service";

export {readStudyPlan,generateStudyPlan,updateStep} from "./study-plan-service";
export {readGraph,generateGraph} from "./knowledge-graph-service";
export {graphInput,planInput,planPatch} from "./mastery-models";

export {mentionedIds,parseCourseCommand,followups} from "./course-commands";

export {citationAnchor} from "./citation-anchor";
export { buildCourseChatSystemPrompt } from "./prompts";
