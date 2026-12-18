import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cloudEnabled, pool } from "./accounts";
import { dataRoot, workspaceScope } from "./data-dir";
import { restoreFiles } from "./cloud-files";

async function openWorkspace(owner: string, url: string, write: boolean) {
  if (!/^[a-f0-9-]{36}$/.test(owner)) throw new Error("Invalid workspace owner");
  if (!cloudEnabled()) {
    return { dir: path.join(dataRoot(), "workspaces", owner), transaction: undefined, finish: async () => {} };
  }
  const clientPool = pool();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-"));
  const db = await clientPool.connect().catch(error => {
    fs.rmdirSync(dir);
    throw error;
  });
  function release(discard = false) {
    db.release(discard);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  try {
    if (write) {
      await db.query("BEGIN");
      await db.query("SET LOCAL lock_timeout = '15s'");
      await db.query("SET LOCAL idle_in_transaction_session_timeout = '320s'");
      // Serialize mutations across function instances, before reading the snapshot.
      const row = await db.query("SELECT id FROM pw_users WHERE id = $1 FOR UPDATE", [owner]);
      if (!row.rows.length) throw new Error("Missing workspace owner");
    }
    const persist = await restoreFiles(db, owner, dir, url);
    if (!write) db.release();
    return {
      dir,
      transaction: write ? db : undefined,
      async finish(success: boolean) {
        if (!write) {
          fs.rmSync(dir, { recursive: true, force: true });
          return;
        }
        let discard = true;
        try {
          if (success) await persist();
          await db.query(success ? "COMMIT" : "ROLLBACK");
          discard = false;
        } finally {
          release(discard);
        }
      },
    };
  } catch (err) {
    release(true);
    throw err;
  }
}

// AI SDK callbacks can write until EOF. Keep the workspace live until the
// producer finishes, and propagate commit failures to the response stream.
function wrapStream(response: Response, finish: (success: boolean) => Promise<void>) {
  const reader = response.body!.getReader();
  let detached = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!detached) controller.enqueue(value);
        }
        await finish(response.ok);
        if (!detached) controller.close();
      } catch (error) {
        await finish(false);
        if (!detached) controller.error(error);
        console.error("Workspace stream failed", error);
      }
    },
    cancel() { detached = true; },
  });
  return new Response(body, { status: response.status, headers: response.headers });
}

export async function runWorkspace<T>(owner: string, url: string, write: boolean, task: () => Promise<T>) {
  const storage = await openWorkspace(owner, url, write);
  const ctx = { owner, dir: storage.dir, transaction: storage.transaction };
  return workspaceScope.run(ctx, async (): Promise<T> => {
    const scope = workspaceScope.getStore()!;
    async function finish(success: boolean) {
      if (scope.closed) return;
      scope.closed = true;
      try {
        scope.close?.();
      } catch (error) {
        await storage.finish(false);
        throw error;
      }
      await storage.finish(success);
    }
    try {
      const result = await task();
      if (result instanceof Response && result.body &&
          /^(text\/plain|text\/event-stream|application\/x-ndjson|audio\/)/i.test(result.headers.get("content-type") || "")) {
        return wrapStream(result, finish) as T;
      }
      await finish(!(result instanceof Response) || result.ok);
      return result;
    } catch (error) {
      await finish(false);
      throw error;
    }
  });
}
