import { NextResponse } from "next/server";
import {
  deleteDocumentById,
  getDocumentDetailById,
  patchDocumentById,
  patchDocumentSchema,
} from "@/features/library/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const document = getDocumentDetailById(id);
    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json({ document });
  }
);

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const parsed = patchDocumentSchema.parse(await req.json());
    return NextResponse.json(patchDocumentById(id, parsed));
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    deleteDocumentById(id);
    return NextResponse.json({ ok: true });
  }
);
