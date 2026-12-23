import { resolveAiTaskRuntime } from "@/features/settings/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { getTodayKey, createId } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { getChunksForUnit } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { getCourseDetail } from "./course-query";
import type { StudyPlan, planInput, planPatch } from "./mastery-models";
export function readStudyPlan(id: string): StudyPlan | null {
  const row = getDb().select({ plan: schema.courses.studyPlanJson }).from(schema.courses).where(eq(schema.courses.id, id)).get();
  if (!row) throw new ApiError(404, "Course not found");
  return row.plan ? JSON.parse(row.plan) : null;
}
function writePlan(id: string, plan: StudyPlan) {
  getDb()
    .update(schema.courses)
    .set({ studyPlanJson: JSON.stringify(plan), updatedAt: Date.now() })
    .where(eq(schema.courses.id, id))
    .run();
  return plan;
}
export function updateStep(id: string, input: z.infer<typeof planPatch>) {
  const plan = readStudyPlan(id),
    step = plan?.steps.find((x) => x.id === input.id);
  if (!plan || !step) throw new ApiError(404, "Step not found");
  step.status = input.status;
  return writePlan(id, plan);
}
export async function generateStudyPlan(id: string, { weights, locale }: z.infer<typeof planInput>) {
  const course = getCourseDetail(id);
  if (!course.documents.length) throw new ApiError(422, "No sources");
  const plan: StudyPlan = { examDate: course.examDate, generatedAt: Date.now(), steps: [], weights, ai: false };
  const today = Date.parse(getTodayKey()),
    day = 86400000;
  const days = course.examDate ? Math.max(1, Math.round((Date.parse(course.examDate) - today) / day) || 1) : 14;
  const priority = (d: (typeof course.documents)[number]) =>
    (weights[d.id] || { core: 4, slides: 3, paper: 2, reference: 1 }[d.role]) *
    (1 + d.weakSpotCount * 0.5 + (100 - (d.masteryScore ?? 50)) / 100 + (100 - d.readingProgress) / 100);
  const docs = course.documents.sort((a, b) => priority(b) - priority(a));
  const total = docs.reduce((n, d) => n + priority(d), 0);
  const vi = locale === "vi";
  for (const d of docs) {
    const weak = course.mastery.weakSpots.filter((w) => w.documentId === d.id);
    const from = d.readingProgress >= 100 ? 1 : Math.max(1, d.currentUnit);
    const size = Math.ceil((d.totalUnits - from + 1) / Math.max(1, Math.round((Math.min(30, days) * priority(d)) / total)));
    function add(unitIndex: number, end: number, topics: string[]) {
      const heading = getChunksForUnit(d.id, unitIndex)[0]?.heading || d.title;
      plan.steps.push({
        id: createId("step"),
        date: "",
        documentId: d.id,
        unitIndex,
        end,
        status: "todo",
        goal: (vi ? "Giải thích và vận dụng " : "Explain and apply ") + (topics.join(", ") || heading),
        practice: vi ? "Ôn 5 thẻ và tự kiểm tra 3 câu" : "Review 5 cards and answer 3 questions",
      });
    }
    for (const w of weak) add(w.unitIndex, w.unitIndex, w.missedTopics);
    for (let i = from; i <= d.totalUnits; i += size)
      if (size > 1 || !weak.some((w) => w.unitIndex === i)) add(i, Math.min(d.totalUnits, i + size - 1), []);
  }
  plan.steps.forEach(
    (s, i) => (s.date = new Date(today + Math.floor((i * days) / plan.steps.length) * day).toISOString().slice(0, 10)),
  );
  const aiTask = resolveAiTaskRuntime("studioGenerate", { courseId: id, locale });
  const cfg = aiTask.config;
  if (cfg) {
    const result = await generateStructuredJson({
      model: createLanguageModelFromConfig(cfg),
      providerType: cfg.providerType,
      providerConfig: cfg,
      schema: z.object({
        steps: z.array(z.object({ id: z.string(), goal: z.string().min(1).max(450), practice: z.string().min(1).max(300) })),
      }),
      prompt: [
        "Personalize the study goals and specific flashcard or quiz exercises in " +
          locale +
          '. JSON {"steps":[{"id":"...","goal":"...","practice":"..."}]}. Preserve step IDs. Focus on missed topics.',
        JSON.stringify(
          plan.steps.map((s) => ({ ...s, excerpt: getChunksForUnit(s.documentId, s.unitIndex)[0]?.content.slice(0, 230) })),
        ),
      ].join("\n"),
      maxOutputTokens: 8000,
    }).catch(()=>null);
    const data=result?.data??{steps:[]};
    for (const step of plan.steps) {
      const match = data.steps.find((x) => x.id === step.id);
      if (match) {
        step.goal = match.goal;
        step.practice = match.practice;
        plan.ai = true;
      }
    }
  }
  return writePlan(id, plan);
}
