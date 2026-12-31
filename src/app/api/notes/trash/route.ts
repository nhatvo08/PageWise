import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import {
  emptyTrash,
  listTrashItems,
  permanentlyDeleteTrashItem,
  restoreAllTrash,
  restoreTrashItem,
} from "@/features/notes/server";

const trashActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("restore"),
    kind: z.enum(["note", "folder", "canvas", "attachment"]),
    id: z.string().min(1),
    restoreSubtree: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal("restore_all"),
  }),
  z.object({
    action: z.literal("delete_permanent"),
    kind: z.enum(["note", "folder", "canvas", "attachment"]),
    id: z.string().min(1),
  }),
  z.object({
    action: z.literal("empty"),
  }),
]);

export const GET = withApiHandler(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const rawKind = sp.get("kind") || "all";
  const kind =
    rawKind === "note" ||
    rawKind === "folder" ||
    rawKind === "canvas" ||
    rawKind === "attachment"
      ? rawKind
      : "all";
  const q = sp.get("q") || undefined;
  return NextResponse.json(listTrashItems({ kind, q }));
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = trashActionSchema.parse(body);

  if (parsed.action === "restore") {
    const res = restoreTrashItem(parsed.kind, parsed.id, {
      restoreSubtree: parsed.restoreSubtree,
    });
    return NextResponse.json({ ok: true, ...res });
  }
  if (parsed.action === "restore_all") {
    const res = restoreAllTrash();
    return NextResponse.json({ ok: true, ...res });
  }
  if (parsed.action === "delete_permanent") {
    permanentlyDeleteTrashItem(parsed.kind, parsed.id);
    return NextResponse.json({ ok: true });
  }
  const res = emptyTrash();
  return NextResponse.json({ ok: true, ...res });
});
