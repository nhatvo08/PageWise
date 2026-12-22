import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { kinds, isExtensionAction, type ExtensionAction } from "./actions";
import { collection, customToolSpec, specs } from "./schemas";
import { identity, listItems, resolveExtensions, saveItem } from "./service";
import { runCli } from "./engines/cli-engine";
import { render } from "./engines/template";
import { buildInputSchema } from "./engines/schema-builder";

export const approvalInput = z.strictObject({
  messageId: z.string().min(1), cardId: z.string().min(1),
  decision: z.enum(["enable","disable","reject","execute"]),
});
export async function approveExtensionAction(raw: unknown) {
  const { messageId, cardId, decision } = approvalInput.parse(raw);
  const db = getDb();
  const { chatMessages, chatSessions } = schema;
  // Resolve the proposal from persisted assistant output. Never trust a client-supplied command.
  const execute = getSqlite().transaction(() => {
    const row = db.select().from(chatMessages).where(eq(chatMessages.id, messageId)).get();
    if (row?.role !== "assistant") throw new ApiError(404, "Message not found");
    const parts: { id: string; type: string; data: ExtensionAction; status?: string }[] = JSON.parse(row.partsJson);
    const card = parts.find(p => p.type === "action-card" && p.id === cardId);
    if (!card || !isExtensionAction(card.data) || card.status !== "pending")
      throw new ApiError(409, "Proposal unavailable or already resolved");
    const data = card.data;
    let run;
    if (decision !== "reject") {
      if (data.kind === "execute_cli_tool") {
        if (decision !== "execute") throw new ApiError(400, "Confirm execution explicitly");
        const spec = customToolSpec.parse(data.spec);
        const session = db.select().from(chatSessions).where(eq(chatSessions.id, row.sessionId)).get();
        if (!session || spec.kind !== "cli") throw new ApiError(400, "Invalid CLI proposal");
        const active = resolveExtensions({ ...session, surface: session.kind === "document" ? "reader" : "standalone" })
          .tools.find(t => t.slug === spec.slug);
        if (!active || JSON.stringify(customToolSpec.parse(active)) !== JSON.stringify(spec))
          throw new ApiError(409, "CLI tool changed or disabled");
        const args = buildInputSchema(spec.inputSchema).parse(data.args);
        const argv = [spec.config.command, ...spec.config.args.map(s => render(s, { ...args, args, input: args.input ?? args }))];
        if (JSON.stringify(argv) !== JSON.stringify(data.argv)) throw new ApiError(409, "Command preview changed");
        run = () => runCli(spec, args, true);
      } else {
        const key = collection.options.find(k => kinds[k] === data.kind);
        if (!key || decision === "execute") throw new ApiError(400, "Invalid action");
        const spec = specs[key].parse(data.spec);
        const found = listItems(key).find(item => identity(item.spec) === identity(spec));
        if (JSON.stringify(found?.spec) !== JSON.stringify(data.previous))
          throw new ApiError(409, "Extension changed since proposal");
        saveItem(key, spec, decision === "enable", found?.id);
      }
    }
    card.status = decision === "reject" ? "dismissed" : "saved";
    db.update(chatMessages).set({ partsJson: JSON.stringify(parts) }).where(eq(chatMessages.id, messageId)).run();
    return run;
  }).immediate();
  return { ok: true, output: execute ? await execute() : undefined };
}
