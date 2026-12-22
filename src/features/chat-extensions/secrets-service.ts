import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { encryptSecret, decryptSecret } from "@/lib/crypto";
import { secretSpec, type ExtensionSecretDTO, type Scope } from "./schemas";
import { resolveScoped, scopeOf } from "./scope";

const table = schema.chatExtensionSecrets;
export function saveSecret(raw: unknown) {
  const { key, value, description, allowedDomains, ...rest } = secretSpec.parse(raw);
  const scope = scopeOf(rest);
  // One deterministic primary key per namespace, including the nullable global scope.
  const id = JSON.stringify([scope.scope, scope.projectId, scope.assistantId, key]);
  const set = { description, allowedDomainsJson: JSON.stringify(allowedDomains),
    valueEncrypted: encryptSecret(value), updatedAt: Date.now() };
  getDb().insert(table).values({ id, key, ...scope, ...set, createdAt: Date.now() })
    .onConflictDoUpdate({ target: table.id, set }).run();
  return { id };
}

export function deleteSecret(id: string) {
  getDb().delete(table).where(eq(table.id, id)).run();
}

export function listSecrets(ctx?: Scope): ExtensionSecretDTO[] {
  const rows = getDb().select().from(table).all();
  return (ctx ? resolveScoped(rows, ctx, r => r.key) : rows).map(r => ({
    id: r.id, key: r.key, description: r.description, scope: secretSpec.shape.scope.parse(r.scope),
    projectId: r.projectId, assistantId: r.assistantId, allowedDomains: JSON.parse(r.allowedDomainsJson),
    hasValue: !!r.valueEncrypted,
  }));
}

export function secretResolver(ctx: Scope, host: string) {
  const used = new Map<string,string>();
  function resolve(key: string) {
    const found = used.get(key);
    if (found) return found;
    const row = resolveScoped(getDb().select().from(table).where(eq(table.key, key)).all(), ctx, r => r.key)[0];
    if (!row || !JSON.parse(row.allowedDomainsJson).includes(host)) throw new Error("Secret unavailable for domain");
    const value = decryptSecret(row.valueEncrypted);
    if (!value) throw new Error("Missing secret");
    used.set(key, value);
    return value;
  }
  function redact(text: string) {
    for (const value of [...used.values()].sort((a,b) => b.length - a.length)) {
      for (const variant of [value, JSON.stringify(value).slice(1,-1), encodeURIComponent(value),
        new URLSearchParams({ v: value }).toString().slice(2), Buffer.from(value).toString("base64")]) {
        text = text.replaceAll(variant, "[REDACTED]");
      }
    }
    return text;
  }
  return { resolve, redact };
}
