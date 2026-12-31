import { buildGenerationCallParams, createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { ApiError } from "@/shared/api/route-handler";
import { getCourseDetail } from "./course-query";

export { getCourseDetail, listCourses } from "./course-query";
export { createCourse, deleteCourse, setCourseDocuments, updateCourse } from "@/lib/learning/course-store";

export function resolveCourseAiProvider(
  taskId: "studioAudio" | "quiz" | "flashcards",
  courseId: string,
  locale: "vi" | "en",
  explicitProviderId?: string
) {
  const aiTask = resolveAiTaskRuntime(taskId, { courseId, locale, explicitProviderId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = aiTask.repairConfig
    ? createLanguageModelFromConfig(aiTask.repairConfig)
    : model;
  const callParams = providerCfg.model
    ? buildGenerationCallParams(providerCfg, { temperature: 0.3 })
    : {};
  const temperature =
    typeof callParams.temperature === "number" ? callParams.temperature : 0.3;
  return { providerCfg, repairConfig: aiTask.repairConfig, model, repairModel, temperature };
}

export function resolveCourseTargetDocuments(
  courseId: string,
  documentIds: string[] | undefined,
  messages: { emptySelection: string; emptyCourse: string }
) {
  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  if (documentIds !== undefined && documentIds.length === 0) {
    throw new ApiError(400, messages.emptySelection);
  }
  const targetDocIds =
    documentIds !== undefined
      ? documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;
  if (targetDocIds.length === 0) {
    throw new ApiError(400, messages.emptyCourse);
  }
  return { course, targetDocIds };
}
