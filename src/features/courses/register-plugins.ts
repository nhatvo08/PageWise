import { studioGeneratorRegistry } from "@/core";
import { generateStudioArtifact } from "./studio-generate-service";
import type { GenerateStudioArtifactInput } from "./schemas";

let registered = false;

/**
 * Idempotently registers PageWise's built-in Course Studio generators into `src/core/studio`.
 */
export function ensureStudioPluginsRegistered(): void {
  if (registered) return;
  registered = true;

  for(const kind of ["slide_deck","slide_overview","infographic","interactive_report","timeline","data_table"] as const){
    const id="course."+kind;
    if(!studioGeneratorRegistry.has(id))studioGeneratorRegistry.register({id,format:"custom",labelVi:kind,labelEn:kind,
      generate:input=>generateStudioArtifact(String(input.courseId),{...input.payload as GenerateStudioArtifactInput,kind})});
  }
  if (!studioGeneratorRegistry.has("course.artifact")) {
    studioGeneratorRegistry.register({
      id: "course.artifact",
      format: "markdown",
      labelVi: "Tài liệu tổng hợp khóa học",
      labelEn: "Course Studio Artifact",
      descVi: "Tạo Study Guide, Briefing, FAQ, So sánh, hoặc Sơ đồ tư duy đa tài liệu.",
      descEn: "Generate multi-source Study Guide, Briefing, FAQ, Comparison, or Mindmap.",
      order: 10,
      generate: (input) => {
        const { courseId, payload } = input as {
          courseId: string;
          payload: GenerateStudioArtifactInput;
        };
        return generateStudioArtifact(courseId, payload);
      },
    });
  }
}
