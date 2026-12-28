import { NextResponse } from "next/server";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  compileHighlightsSchema,
  compileHighlightsToNote,
  createNote,
  createNoteSchema,
  deepenCompiledHighlightNoteSchema,
  deepenCompiledHighlightNoteWithAi,
  listNotesAndHighlights,
} from "@/features/notes/server";

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const result = listNotesAndHighlights({
    documentId: searchParams.get("documentId"),
    folderId: searchParams.get("folderId"),
    standaloneOnly: searchParams.get("standaloneOnly") === "true",
    q: searchParams.get("q") || "",
    category: searchParams.get("category") || "all",
    tag: searchParams.get("tag") || "",
    pinnedOnly: searchParams.get("pinnedOnly") === "true",
    includeHighlights: searchParams.get("includeHighlights") === "true",
    includeVaultMeta: searchParams.get("includeVaultMeta") === "true",
  });
  return NextResponse.json(result);
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  if (body?.action === "compile_highlights") {
    const parsed = compileHighlightsSchema.parse(body);
    const result = compileHighlightsToNote(parsed);
    return NextResponse.json(result, { status: 201 });
  }
  if (body?.action === "deepen_compiled_note") {
    const parsed = deepenCompiledHighlightNoteSchema.parse(body);
    const result = await deepenCompiledHighlightNoteWithAi(parsed, req.signal);
    return NextResponse.json(result);
  }
  const parsed = createNoteSchema.parse(body);
  const note = createNote(parsed);
  return NextResponse.json({ note }, { status: 201 });
});
