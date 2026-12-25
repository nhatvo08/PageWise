import { apiFetch } from "@/shared/api/http-client";
import type {
  AttachCourseSourceInput,
  CourseChatSessionDetail,
  CourseChatSessionSummary,
  CourseDetail,
  CourseDocRole,
  CourseExamRequestInput,
  CourseExamResult,
  CourseExamSession,
  CourseFlashcardDraft,
  CourseListItem,
  CourseOverview,
  CourseSourceGuide,
  CourseSourcePassagePreview,
  CourseStudioItem,
  CreateCourseChatSessionInput,
  CreateCourseInput,
  CreateCourseStudioNoteInput,
  GenerateCourseAudioInput,
  GenerateStudioArtifactInput,
  RelatedConceptHit,
  UpdateCourseChatSessionInput,
  UpdateCourseInput,
  UpdateCourseStudioItemInput,
} from "./schemas";

export function listCoursesApi() {
  return apiFetch<{ courses: CourseListItem[] }>("/api/courses");
}

export function createCourseApi(payload: CreateCourseInput) {
  return apiFetch<{ course: CourseDetail }>("/api/courses", {
    method: "POST",
    body: payload,
  });
}

export function getCourseDetailApi(courseId: string) {
  return apiFetch<{ course: CourseDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}`
  );
}

export function updateCourseApi(courseId: string, payload: UpdateCourseInput) {
  return apiFetch<{ course: CourseDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

export function deleteCourseApi(courseId: string) {
  return apiFetch<{ ok: boolean }>(
    `/api/courses/${encodeURIComponent(courseId)}`,
    {
      method: "DELETE",
    }
  );
}

export function setCourseDocumentsApi(
  courseId: string,
  documents: Array<{
    documentId: string;
    role: CourseDocRole;
    groupName?: string; notes?: string; sortOrder?: number;
  }>
) {
  return apiFetch<{ course: CourseDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}/documents`,
    {
      method: "PUT",
      body: { documents },
    }
  );
}

export function attachCourseSourceApi(
  courseId: string,
  payload: AttachCourseSourceInput
) {
  return apiFetch<{ course: CourseDetail; documentId: string }>(
    `/api/courses/${encodeURIComponent(courseId)}/sources/attach`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function getSourcePassageApi(
  courseId: string,
  docId: string,
  unitIndex?: number,
  query?: string
) {
  const params = new URLSearchParams();
  if (unitIndex) params.set("unit", String(unitIndex));
  if (query) params.set("q", query);
  const qs = params.toString();
  return apiFetch<{ preview: CourseSourcePassagePreview }>(
    `/api/courses/${encodeURIComponent(courseId)}/sources/${encodeURIComponent(docId)}/guide${qs ? `?${qs}` : ""}`
  );
}

export function generateSourceGuideApi(
  courseId: string,
  docId: string,
  payload: { locale: "vi" | "en"; force?: boolean; providerId?: string }
) {
  return apiFetch<{ guide: CourseSourceGuide }>(
    `/api/courses/${encodeURIComponent(courseId)}/sources/${encodeURIComponent(docId)}/guide`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function generateCourseOverviewApi(
  courseId: string,
  payload: {
    documentIds?: string[];
    locale: "vi" | "en";
    force?: boolean;
    providerId?: string;
  }
) {
  return apiFetch<{ overview: CourseOverview }>(
    `/api/courses/${encodeURIComponent(courseId)}/overview`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function listCourseChatSessionsApi(courseId: string) {
  return apiFetch<{ sessions: CourseChatSessionSummary[] }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions`
  );
}

export function createCourseChatSessionApi(
  courseId: string,
  payload: Partial<CreateCourseChatSessionInput> = {}
) {
  return apiFetch<{ session: CourseChatSessionDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function getCourseChatSessionApi(courseId: string, sessionId: string) {
  return apiFetch<{ session: CourseChatSessionDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}`
  );
}

export function updateCourseChatSessionApi(
  courseId: string,
  sessionId: string,
  payload: UpdateCourseChatSessionInput
) {
  return apiFetch<{ session: CourseChatSessionDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

export function deleteCourseChatSessionApi(
  courseId: string,
  sessionId: string
) {
  return apiFetch<{ ok: boolean }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "DELETE",
    }
  );
}

export function switchCourseChatBranchApi(
  courseId: string,
  sessionId: string,
  messageId: string
) {
  return apiFetch<{ session: CourseChatSessionDetail }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}/branch`,
    {
      method: "POST",
      body: { messageId },
    }
  );
}

export function listCourseChatActiveRunsApi(courseId: string, sessionId: string) {
  return apiFetch<{
    runs: Array<{
      runId: string;
      sessionId: string;
      assistantId: string;
      userMessageId?: string;
      model?: string;
      providerName?: string;
      status: string;
    }>;
  }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}/runs`
  );
}

export function stopCourseChatRunsApi(courseId: string, sessionId: string) {
  return apiFetch<{ ok: boolean; stoppedCount: number }>(
    `/api/courses/${encodeURIComponent(courseId)}/sessions/${encodeURIComponent(sessionId)}/runs`,
    {
      method: "DELETE",
    }
  );
}

export function listCourseStudioItemsApi(courseId: string) {
  return apiFetch<{ items: CourseStudioItem[] }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio`
  );
}

export function createCourseStudioNoteApi(
  courseId: string,
  payload: CreateCourseStudioNoteInput
) {
  return apiFetch<{ item: CourseStudioItem }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function updateCourseStudioItemApi(
  courseId: string,
  itemId: string,
  payload: UpdateCourseStudioItemInput
) {
  return apiFetch<{ item: CourseStudioItem }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

export function deleteCourseStudioItemApi(courseId: string, itemId: string) {
  return apiFetch<{ ok: boolean }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio/${encodeURIComponent(itemId)}`,
    {
      method: "DELETE",
    }
  );
}

export function generateStudioArtifactApi(
  courseId: string,
  payload: GenerateStudioArtifactInput
) {
  return apiFetch<{ item: CourseStudioItem }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio/generate`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function convertStudioItemToSourceApi(courseId: string, itemId: string) {
  return apiFetch<{
    item: CourseStudioItem;
    course: CourseDetail;
    documentId: string;
  }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio/${encodeURIComponent(itemId)}/convert-source`,
    { method: "POST", body: {} }
  );
}

export function exportStudioItemToVaultNotesApi(
  courseId: string,
  itemId: string
) {
  return apiFetch<{ item: CourseStudioItem; noteId: string }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio/${encodeURIComponent(itemId)}/export-note`,
    { method: "POST", body: {} }
  );
}

export function previewCourseFlashcardsApi(
  courseId: string,
  payload: {
    count?: number;
    cardStyle?: "mixed" | "qa" | "cloze";
    focusWeakSpots?: boolean;
    documentIds?: string[];
    locale: "vi" | "en";
  }
) {
  return apiFetch<{ cards: CourseFlashcardDraft[] }>(
    `/api/courses/${encodeURIComponent(courseId)}/flashcards/generate`,
    {
      method: "POST",
      body: { action: "preview", ...payload },
    }
  );
}

export function commitCourseFlashcardsApi(
  courseId: string,
  cards: CourseFlashcardDraft[]
) {
  return apiFetch<{ createdCount: number; cardIds: string[] }>(
    `/api/courses/${encodeURIComponent(courseId)}/flashcards/generate`,
    {
      method: "POST",
      body: { action: "commit", cards },
    }
  );
}

export function generateCourseAudioOverviewApi(
  courseId: string,
  payload: Partial<GenerateCourseAudioInput>
) {
  return apiFetch<{ item: CourseStudioItem }>(
    `/api/courses/${encodeURIComponent(courseId)}/studio/audio`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function generateCourseExamApi(
  courseId: string,
  payload: Partial<CourseExamRequestInput>
) {
  return apiFetch<{ exam: CourseExamResult }>(
    `/api/courses/${encodeURIComponent(courseId)}/exam`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function getRelatedConceptsApi(
  documentId: string,
  query: string,
  limit = 6
) {
  return apiFetch<{ related: RelatedConceptHit[] }>(
    `/api/documents/${encodeURIComponent(documentId)}/related?q=${encodeURIComponent(query)}&limit=${limit}`
  );
}

export function examSessionsApi(courseId: string) {
  const url = "/api/courses/" + encodeURIComponent(courseId) + "/exam/sessions";
  return {
    list: () => apiFetch<{ sessions: CourseExamSession[] }>(url),
    start: (body: Partial<CourseExamRequestInput>) =>
      apiFetch<{ session: CourseExamSession }>(url, { method: "POST", body }),
    submit: (id: string, answers: Record<string, string>) =>
      apiFetch<{ session: CourseExamSession }>(url, {
        method: "PUT",
        body: { id, answers },
      }),
  };
}
