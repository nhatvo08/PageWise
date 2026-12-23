import { withApiHandler } from "@/shared/api/route-handler";
import { readStudyPlan, generateStudyPlan, updateStep, planInput, planPatch } from "@/features/courses/server";
type Context = { params: Promise<{ id: string }> };
export const GET = withApiHandler(async (_: Request, ctx: Context) => Response.json({ plan: readStudyPlan((await ctx.params).id) }));
export const POST = withApiHandler(async (req: Request, ctx: Context) =>
  Response.json({ plan: await generateStudyPlan((await ctx.params).id, planInput.parse(await req.json())) }),
);
export const PATCH = withApiHandler(async (req: Request, ctx: Context) =>
  Response.json({ plan: updateStep((await ctx.params).id, planPatch.parse(await req.json())) }),
);
