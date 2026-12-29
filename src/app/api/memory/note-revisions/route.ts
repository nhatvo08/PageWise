import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  createManualNoteSnapshot,
  listNoteRevisions,
  noteRevisionActionSchema,
  restoreNoteRevision,
} from "@/features/memory/server";

const MAX_MEMORY_JSON_BYTES = 64 * 1024;

export const GET = withApiHandler(async (req: Request) => {
  const noteId = new URL(req.url).searchParams.get("noteId")?.trim();
  if (!noteId) throw new ApiError(400, "noteId is required");
  return Response.json({ revisions: listNoteRevisions(noteId) });
});

export const POST = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_MEMORY_JSON_BYTES);
  const input = noteRevisionActionSchema.parse(
    JSON.parse(buf.toString("utf8")) as unknown
  );
  if (input.action === "snapshot") {
    return Response.json(
      createManualNoteSnapshot(input.noteId, input.changeSummary),
      { status: 201 }
    );
  }
  return Response.json(restoreNoteRevision(input.noteId, input.revisionId));
});
