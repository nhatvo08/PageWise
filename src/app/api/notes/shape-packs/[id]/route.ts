import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import { getCompiledShapePackById } from "@/features/notes/server";

export const GET = withApiHandler(
  async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const { id } = await ctx.params;
    const pack = getCompiledShapePackById(id);

    const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
    const offsetParam = req.nextUrl.searchParams.get("offset");
    const limitParam = req.nextUrl.searchParams.get("limit");

    let shapes = pack.shapes;
    if (q) {
      shapes = shapes.filter(
        (s) =>
          s.id.toLowerCase().includes(q) ||
          s.labelEn.toLowerCase().includes(q) ||
          s.labelVi.toLowerCase().includes(q) ||
          (s.tags?.some((t) => t.toLowerCase().includes(q)) ?? false)
      );
    }

    const totalShapes = shapes.length;
    if (offsetParam !== null || limitParam !== null) {
      const offset = Math.max(0, Number(offsetParam) || 0);
      const limit = Math.max(1, Math.min(500, Number(limitParam) || 120));
      shapes = shapes.slice(offset, offset + limit);
    }

    return NextResponse.json(
      {
        pack: { ...pack, shapes },
        totalShapes,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=3600",
        },
      }
    );
  }
);
