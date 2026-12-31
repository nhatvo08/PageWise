import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  createCustomNoteTemplate,
  createCustomTemplateSchema,
  listCustomNoteTemplates,
} from "@/features/notes/server";

export const GET = withApiHandler(async () => {
  return NextResponse.json({ templates: listCustomNoteTemplates() });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createCustomTemplateSchema.parse(body);
  const template = createCustomNoteTemplate(parsed);
  return NextResponse.json({ template }, { status: 201 });
});
