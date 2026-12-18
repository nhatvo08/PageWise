import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  redetectDocumentToc,
  redetectTocSchema,
  updateDocumentToc,
  updateTocSchema,
} from "@/features/toc/server";

export const POST = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = redetectTocSchema.parse(body);

    const result = await redetectDocumentToc({
      documentId: id,
      mode: parsed.mode,
      locale: parsed.locale,
      abortSignal: req.signal,
    });

    return NextResponse.json(result);
  }
);

export const PUT = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateTocSchema.parse(body);

    const result = updateDocumentToc(id, parsed.toc);
    return NextResponse.json(result);
  }
);
