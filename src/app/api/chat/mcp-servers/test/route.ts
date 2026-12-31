import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { testMcpServerConnection } from "@/features/chat/server";
import { assertCapabilityUnlocked } from "@/features/settings/server";

const testSchema = z.object({
  id: z.string().min(1),
});

export const POST = withApiHandler(async (req: Request) => {
  assertCapabilityUnlocked("external_mcp");
  const { id } = testSchema.parse(await req.json());
  const result = await testMcpServerConnection(id);
  return NextResponse.json(result);
});
