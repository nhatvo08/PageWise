import { z } from "zod";

export const notebookConfigSchema = z.object({
  persona: z.enum(["tutor", "critic", "exam", "executive", "custom"]).default("tutor"),
  customInstructions: z.string().max(4000).default(""),
  responseLength: z.enum(["short", "balanced", "deep"]).default("balanced"),
  strictGrounding: z.boolean().default(true),
});
