import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createChatSkill,
  deleteChatSkill,
  duplicateChatSkill,
  listChatSkills,
  resetBuiltInSkill,
  updateChatSkill,
} from "@/features/chat/server";

const referenceSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(30_000),
});

const toolPresetsSchema = z
  .object({
    webSearch: z.boolean().optional(),
    urlContext: z.boolean().optional(),
    codeExecution: z.boolean().optional(),
    workspaceTools: z.boolean().optional(),
  })
  .optional();

const createSkillSchema = z.object({
  action: z.enum(["create", "duplicate", "reset"]).optional().default("create"),
  sourceId: z.string().optional(),
  slug: z.string().max(60).optional(),
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  icon: z.string().max(40).optional(),
  category: z.string().max(40).optional(),
  instructionsMarkdown: z.string().max(60_000).optional(),
  references: z.array(referenceSchema).max(20).optional(),
  toolPresets: toolPresetsSchema,
  enabled: z.boolean().optional(),
  scope: z.enum(["global", "project"]).optional(),
  projectId: z.string().nullable().optional(),
});

const updateSkillSchema = z.object({
  id: z.string().min(1),
  slug: z.string().max(60).optional(),
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  icon: z.string().max(40).optional(),
  category: z.string().max(40).optional(),
  instructionsMarkdown: z.string().max(60_000).optional(),
  references: z.array(referenceSchema).max(20).optional(),
  toolPresets: toolPresetsSchema,
  enabled: z.boolean().optional(),
  scope: z.enum(["global", "project"]).optional(),
  projectId: z.string().nullable().optional(),
});

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId")?.trim() || null;
  const includeDisabled = searchParams.get("includeDisabled") !== "0";
  const skills = listChatSkills({ projectId, includeDisabled });
  return NextResponse.json({ skills });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = createSkillSchema.parse(await req.json());
  if (body.action === "duplicate") {
    if (!body.sourceId) throw new ApiError(400, "sourceId is required");
    const skill = duplicateChatSkill(body.sourceId);
    if (!skill) throw new ApiError(404, "Skill not found");
    return NextResponse.json({ skill });
  }
  if (body.action === "reset") {
    if (!body.sourceId) throw new ApiError(400, "sourceId is required");
    const skill = resetBuiltInSkill(body.sourceId);
    if (!skill) throw new ApiError(404, "Built-in skill not found");
    return NextResponse.json({ skill });
  }
  if (!body.name?.trim()) {
    throw new ApiError(400, "Skill name is required");
  }
  const skill = createChatSkill({
    slug: body.slug,
    name: body.name,
    description: body.description,
    icon: body.icon,
    category: body.category,
    instructionsMarkdown: body.instructionsMarkdown ?? "",
    references: body.references,
    toolPresets: body.toolPresets,
    enabled: body.enabled,
    scope: body.scope,
    projectId: body.projectId,
  });
  return NextResponse.json({ skill }, { status: 201 });
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = updateSkillSchema.parse(await req.json());
  const { id, ...patch } = body;
  const skill = updateChatSkill(id, patch);
  if (!skill) throw new ApiError(404, "Skill not found");
  return NextResponse.json({ skill });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim();
  if (!id) throw new ApiError(400, "Skill id is required");
  const ok = deleteChatSkill(id);
  if (!ok) throw new ApiError(404, "Skill not found");
  return NextResponse.json({ ok: true });
});
