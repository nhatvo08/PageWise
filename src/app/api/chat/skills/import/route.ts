import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createChatSkill,
  importSkillFromZip,
  parseSkillMarkdown,
} from "@/features/chat/server";

export const POST = withApiHandler(async (req: Request) => {
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "Skill file (.md or .zip) is required");
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const name = file.name || "Imported Skill";
    if (name.toLowerCase().endsWith(".zip")) {
      const skill = await importSkillFromZip(buf, name.replace(/\.zip$/i, ""));
      return NextResponse.json({ skill }, { status: 201 });
    }
    const parsed = parseSkillMarkdown(
      buf.toString("utf8"),
      name.replace(/\.md$/i, "")
    );
    const skill = createChatSkill(parsed);
    return NextResponse.json({ skill }, { status: 201 });
  }

  const body = (await req.json()) as { markdown?: string; name?: string };
  if (!body.markdown?.trim()) {
    throw new ApiError(400, "markdown content is required");
  }
  const parsed = parseSkillMarkdown(body.markdown, body.name || "Imported Skill");
  const skill = createChatSkill(parsed);
  return NextResponse.json({ skill }, { status: 201 });
});
