import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { createId, safeJsonParse } from "@/lib/utils";

export type McpTransportType = "http" | "sse" | "stdio";

export interface ChatMcpServerDTO {
  id: string;
  name: string;
  slug: string;
  transport: McpTransportType;
  url: string;
  headerKeys: string[];
  command: string;
  args: string[];
  envKeys: string[];
  enabled: boolean;
  allowedTools: string[];
  createdAt: number;
  updatedAt: number;
}

export function isLocalStdioMcpAllowed(): boolean {
  if (process.env.PAGEWISE_PUBLIC === "1") return false;
  const explicit = (process.env.PAGEWISE_ENABLE_LOCAL_MCP || "").trim().toLowerCase();
  if (explicit === "true" || explicit === "1") return true;
  if (explicit === "false" || explicit === "0") return false;
  const cloudMode = (process.env.PAGEWISE_CLOUD_MODE || "").trim().toLowerCase();
  return cloudMode !== "true" && cloudMode !== "1";
}

export function normalizeMcpSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 28);
  return cleaned || `mcp_${Date.now().toString(36)}`;
}

function decryptRecord(encrypted: string): Record<string, string> {
  if (!encrypted) return {};
  try {
    const raw = decryptSecret(encrypted);
    const parsed = safeJsonParse<Record<string, unknown>>(raw, {});
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && k.trim()) out[k.trim()] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function encryptRecord(rec?: Record<string, string>): string {
  if (!rec) return "";
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    const key = k.trim();
    if (key && typeof v === "string") cleaned[key] = v;
  }
  if (Object.keys(cleaned).length === 0) return "";
  return encryptSecret(JSON.stringify(cleaned));
}

function rowToDto(row: typeof schema.chatMcpServers.$inferSelect): ChatMcpServerDTO {
  const headers = decryptRecord(row.headersEncrypted);
  const env = decryptRecord(row.envEncrypted);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    transport:
      row.transport === "stdio"
        ? "stdio"
        : row.transport === "sse"
          ? "sse"
          : "http",
    url: row.url,
    headerKeys: Object.keys(headers),
    command: row.command,
    args: safeJsonParse<string[]>(row.argsJson, []),
    envKeys: Object.keys(env),
    enabled: row.enabled === 1,
    allowedTools: safeJsonParse<string[]>(row.allowedToolsJson, []),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function getMcpServerRowById(
  id: string
): typeof schema.chatMcpServers.$inferSelect | undefined {
  return getDb()
    .select()
    .from(schema.chatMcpServers)
    .where(eq(schema.chatMcpServers.id, id))
    .get();
}

export function getMcpServerDecryptedSecrets(
  row: typeof schema.chatMcpServers.$inferSelect
): { headers: Record<string, string>; env: Record<string, string> } {
  return {
    headers: decryptRecord(row.headersEncrypted),
    env: decryptRecord(row.envEncrypted),
  };
}

export function listMcpServers(opts?: { onlyEnabled?: boolean }): ChatMcpServerDTO[] {
  const db = getDb();
  const rows = opts?.onlyEnabled
    ? db
        .select()
        .from(schema.chatMcpServers)
        .where(eq(schema.chatMcpServers.enabled, 1))
        .orderBy(asc(schema.chatMcpServers.name))
        .all()
    : db
        .select()
        .from(schema.chatMcpServers)
        .orderBy(asc(schema.chatMcpServers.name))
        .all();
  return rows.map(rowToDto);
}

export interface CreateMcpServerInput {
  name: string;
  slug?: string;
  transport: McpTransportType;
  url?: string;
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  enabled?: boolean;
  allowedTools?: string[];
}

export function createMcpServer(input: CreateMcpServerInput): ChatMcpServerDTO {
  if (input.transport === "stdio" && !isLocalStdioMcpAllowed()) {
    throw new Error("Local stdio MCP servers are disabled in cloud mode");
  }
  if ((input.transport === "http" || input.transport === "sse") && !input.url?.trim()) {
    throw new Error("URL is required for HTTP/SSE MCP servers");
  }
  if (input.transport === "stdio" && !input.command?.trim()) {
    throw new Error("Command is required for stdio MCP servers");
  }

  const db = getDb();
  const now = Date.now();
  const baseSlug = normalizeMcpSlug(input.slug || input.name);
  let slug = baseSlug;
  let suffix = 2;
  while (
    db
      .select({ id: schema.chatMcpServers.id })
      .from(schema.chatMcpServers)
      .where(eq(schema.chatMcpServers.slug, slug))
      .get()
  ) {
    slug = `${baseSlug.slice(0, 22)}_${suffix}`;
    suffix += 1;
  }

  const row = {
    id: createId("mcp"),
    name: input.name.trim().slice(0, 100),
    slug,
    transport: input.transport,
    url: (input.url ?? "").trim().slice(0, 500),
    headersEncrypted: encryptRecord(input.headers),
    command: (input.command ?? "").trim().slice(0, 200),
    argsJson: JSON.stringify((input.args ?? []).slice(0, 40)),
    envEncrypted: encryptRecord(input.env),
    enabled: input.enabled === false ? 0 : 1,
    allowedToolsJson: JSON.stringify((input.allowedTools ?? []).slice(0, 100)),
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.chatMcpServers).values(row).run();
  return rowToDto(row);
}

export interface UpdateMcpServerInput {
  name?: string;
  transport?: McpTransportType;
  url?: string;
  headers?: Record<string, string>;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  enabled?: boolean;
  allowedTools?: string[];
}

export function updateMcpServer(
  id: string,
  patch: UpdateMcpServerInput
): ChatMcpServerDTO | null {
  const existing = getMcpServerRowById(id);
  if (!existing) return null;
  const nextTransport = patch.transport ?? (existing.transport as McpTransportType);
  if (nextTransport === "stdio" && !isLocalStdioMcpAllowed()) {
    throw new Error("Local stdio MCP servers are disabled in cloud mode");
  }

  const db = getDb();
  db.update(schema.chatMcpServers)
    .set({
      updatedAt: Date.now(),
      ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 100) || existing.name } : {}),
      ...(patch.transport !== undefined ? { transport: patch.transport } : {}),
      ...(patch.url !== undefined ? { url: patch.url.trim().slice(0, 500) } : {}),
      ...(patch.headers !== undefined ? { headersEncrypted: encryptRecord(patch.headers) } : {}),
      ...(patch.command !== undefined ? { command: patch.command.trim().slice(0, 200) } : {}),
      ...(patch.args !== undefined ? { argsJson: JSON.stringify(patch.args.slice(0, 40)) } : {}),
      ...(patch.env !== undefined ? { envEncrypted: encryptRecord(patch.env) } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled ? 1 : 0 } : {}),
      ...(patch.allowedTools !== undefined
        ? { allowedToolsJson: JSON.stringify(patch.allowedTools.slice(0, 100)) }
        : {}),
    })
    .where(eq(schema.chatMcpServers.id, id))
    .run();

  const updated = getMcpServerRowById(id);
  return updated ? rowToDto(updated) : null;
}

export function deleteMcpServer(id: string): boolean {
  const existing = getMcpServerRowById(id);
  if (!existing) return false;
  getDb()
    .delete(schema.chatMcpServers)
    .where(eq(schema.chatMcpServers.id, id))
    .run();
  return true;
}
