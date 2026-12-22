import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  exportSkillToZip,
  getChatSkillById,
  serializeSkillMarkdown,
} from "@/features/chat/server";

export const GET = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await context.params;
    const skill = getChatSkillById(id);
    if (!skill) {
      throw new ApiError(404, "Skill not found");
    }
    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") === "zip" ? "zip" : "md";

    if (format === "zip") {
      const buf = await exportSkillToZip(skill);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${skill.slug}.zip"`,
        },
      });
    }

    const md = serializeSkillMarkdown(skill);
    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${skill.slug}.SKILL.md"`,
      },
    });
  }
);
