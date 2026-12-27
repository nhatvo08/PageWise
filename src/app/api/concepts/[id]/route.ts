import { NextResponse } from "next/server";
import {
  deleteConcept,
  getConceptDetail,
  updateConcept,
  updateMisconceptionSchema,
  updateMisconceptionStatus,
} from "@/features/concepts/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const GET = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const detail = getConceptDetail(id);
    return NextResponse.json(detail);
  }
);

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();

    if (body && typeof body === "object" && "misconceptionId" in body) {
      const parsed = updateMisconceptionSchema.parse(body);
      const res = updateMisconceptionStatus(parsed.misconceptionId, parsed.status);
      return NextResponse.json(res);
    }

    const concept = updateConcept(id, body);
    return NextResponse.json({ concept });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    return NextResponse.json(deleteConcept(id));
  }
);
