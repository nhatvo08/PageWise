import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getControlCenterSnapshot,
  runControlCenterRepairAction,
} from "@/features/settings/server";
import { withApiHandler } from "@/shared/api/route-handler";

const repairSchema = z.object({
  action: z.enum([
    "repair_broken_refs",
    "clean_orphan_overrides",
    "reset_circuit_breakers",
  ]),
});

export const GET = withApiHandler(async () => {
  return NextResponse.json(getControlCenterSnapshot());
});

export const POST = withApiHandler(async (req: Request) => {
  const body = repairSchema.parse(await req.json());
  const result = runControlCenterRepairAction(body.action);
  return NextResponse.json(result);
});
