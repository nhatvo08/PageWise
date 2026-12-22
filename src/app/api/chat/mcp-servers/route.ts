import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createMcpServer,
  deleteMcpServer,
  isLocalStdioMcpAllowed,
  listMcpServers,
  updateMcpServer,
} from "@/features/chat/server";

const createSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().max(40).optional(),
  transport: z.enum(["http", "sse", "stdio"]).default("http"),
  url: z.string().max(500).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  command: z.string().max(200).optional(),
  args: z.array(z.string()).max(40).optional(),
  env: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().optional(),
  allowedTools: z.array(z.string()).max(100).optional(),
});

const updateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100).optional(),
  transport: z.enum(["http", "sse", "stdio"]).optional(),
  url: z.string().max(500).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  command: z.string().max(200).optional(),
  args: z.array(z.string()).max(40).optional(),
  env: z.record(z.string(), z.string()).optional(),
  enabled: z.boolean().optional(),
  allowedTools: z.array(z.string()).max(100).optional(),
});

export const GET = withApiHandler(async () => {
  return NextResponse.json({
    servers: listMcpServers(),
    localStdioAllowed: isLocalStdioMcpAllowed(),
  });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = createSchema.parse(await req.json());
  try {
    const server = createMcpServer(body);
    return NextResponse.json({ server }, { status: 201 });
  } catch (err) {
    throw new ApiError(400, err instanceof Error ? err.message : "Invalid MCP server config");
  }
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = updateSchema.parse(await req.json());
  const { id, ...patch } = body;
  try {
    const server = updateMcpServer(id, patch);
    if (!server) throw new ApiError(404, "MCP server not found");
    return NextResponse.json({ server });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(400, err instanceof Error ? err.message : "Failed to update MCP server");
  }
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim();
  if (!id) throw new ApiError(400, "Server id is required");
  const ok = deleteMcpServer(id);
  if (!ok) throw new ApiError(404, "MCP server not found");
  return NextResponse.json({ ok: true });
});
