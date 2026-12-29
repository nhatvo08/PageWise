import fs from "node:fs";
import { z } from "zod";

const ratio = z.number().min(0).max(1);
const score = z.number().min(0).max(5);
const observation = z.object({
  day: z.number().int().nonnegative(), correct: z.boolean(), hint: z.boolean(), revealed: z.boolean(),
  transfer: z.boolean(), confidence: ratio, prediction: ratio, verifiedBefore: z.boolean(),
  misconception: z.boolean(), missingPrerequisite: z.boolean(), detectedPrerequisite: z.boolean(),
  bloom: z.enum(["remember", "understand", "apply", "analyze", "evaluate", "create"]),
  explanation: score, counterargument: score, foundError: z.boolean(), foundAssumption: z.boolean(),
}).strict();

export const profileSchema = z.object({
  method: z.enum(["reading", "ai", "active_recall"]),
  pre: ratio, post: ratio, minutes: z.number().positive(), reviewDebt: z.number().int().nonnegative(),
  observations: z.array(observation).min(1).max(1000),
}).strict().refine(p => p.observations.every((o, i, all) => i === 0 || o.day >= all[i - 1].day));

export type Profile = z.infer<typeof profileSchema>;
export const studySchema = z.object({
  consent: z.literal(true), source: z.literal("observed"),
  profiles: z.array(profileSchema).max(10000),
}).strict();

export const uxSchema = z.object({
  consent: z.literal(true), source: z.literal("observed"),
  tasks: z.array(z.object({
    task: z.enum(["import", "find", "ask", "cite", "card", "review", "export"]),
    locale: z.enum(["vi", "en"]), success: z.boolean(), discovered: z.boolean(),
    seconds: z.number().positive(), familiarizationSeconds: z.number().nonnegative(),
    mistakes: z.number().int().nonnegative(), recovered: z.boolean(), keyboard: z.boolean(),
    satisfaction: score, load: score, consistency: score, localization: score,
  }).strict()).max(10000),
}).strict();

// Fail closed without printing file paths, free text or individual ratings.
export function observations<T>(env: string, schema: z.ZodType<T>): T | null {
  const file = process.env[env];
  if (!file) return null;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024 || !file.endsWith(".json")) throw new Error();
    return schema.parse(JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")));
  } catch {
    throw new Error("Invalid consent, format or observations in " + env);
  }
}
