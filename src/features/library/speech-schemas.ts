import { z } from "zod";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import { importUrlSchema } from "./schemas";

const videoUrl = importUrlSchema.shape.url.refine(url => !!extractYouTubeVideoId(url));
const lessonInput = importUrlSchema.extend({
  url: videoUrl, videoMode: z.enum(["auto", "speech"]), pastedText: z.undefined().optional(),
});

export const clipSchema = z.object({
  start: z.number().int().min(0).max(604800),
  end: z.number().int().positive().max(604800),
}).refine(clip => clip.end > clip.start && clip.end - clip.start <= 180);

export const speechCueSchema = z.object({
  startSeconds: z.number().min(0).max(604800),
  endSeconds: z.number().positive().max(604800),
  text: z.string().trim().min(1).max(2000),
});

export const speechPlanSchema = z.object({
  title: z.string().max(500),
  author: z.string().max(500),
  duration: z.number().int().positive().max(604800),
  clips: z.array(clipSchema).min(1).max(120),
});

export const speechRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin"), input: lessonInput }),
  z.object({ action: z.literal("clip"), url: videoUrl, clip: clipSchema }),
  z.object({
    action: z.literal("finish"), input: lessonInput, plan: speechPlanSchema,
    parts: z.array(z.array(speechCueSchema).max(300)).min(1).max(120),
  }),
]);

export type SpeechRequest = z.infer<typeof speechRequestSchema>;
export type SpeechPlan = z.infer<typeof speechPlanSchema>;
export type SpeechClip = z.infer<typeof clipSchema>;
export type SpeechStart = { id: string } | { plan: SpeechPlan };
