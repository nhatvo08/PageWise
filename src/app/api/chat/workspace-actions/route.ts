import { NextResponse } from "next/server";
import {
  approveWorkspaceAction,
  approveWorkspaceActionSchema,
} from "@/features/chat/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const input = approveWorkspaceActionSchema.parse(await req.json());
  return NextResponse.json({ result: approveWorkspaceAction(input) });
});
