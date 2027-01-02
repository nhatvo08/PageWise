import fs from "fs";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import type { SandboxWorkspaceRecord } from "./ide-schemas";
import { saveSandboxNotebook } from "./runs-service";
import type { SandboxTemplateId } from "./schemas";
import { getSandboxTemplate } from "./templates";
import { listSandboxFiles, writeSandboxFileText } from "./workspace-fs-service";
import { clearWorkspaceMirrorCache, getPersistentWorkspaceDir } from "./workspace-mirror-service";

function rowToWorkspace(
  row: typeof schema.sandboxWorkspaces.$inferSelect
): SandboxWorkspaceRecord {
  const files = listSandboxFiles({ sessionId: row.sessionId });
  return {
    id: row.id,
    sessionId: row.sessionId,
    name: row.name,
    description: row.description,
    pythonExecutable: row.pythonExecutable,
    venvPath: row.venvPath,
    activeFile: row.activeFile,
    openTabs: safeJsonParse<string[]>(row.openTabsJson, []),
    breakpoints: safeJsonParse<Record<string, number[]>>(row.breakpointsJson, {}),
    fileCount: files.length,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listSandboxWorkspaces(): SandboxWorkspaceRecord[] {
  const rows = getDb()
    .select()
    .from(schema.sandboxWorkspaces)
    .orderBy(desc(schema.sandboxWorkspaces.updatedAt))
    .all();
  return rows.map(rowToWorkspace);
}

export function getSandboxWorkspaceById(id: string): SandboxWorkspaceRecord | null {
  const row = getDb()
    .select()
    .from(schema.sandboxWorkspaces)
    .where(eq(schema.sandboxWorkspaces.id, id))
    .get();
  return row ? rowToWorkspace(row) : null;
}

export function getSandboxWorkspaceBySessionId(sessionId: string): SandboxWorkspaceRecord | null {
  const row = getDb()
    .select()
    .from(schema.sandboxWorkspaces)
    .where(eq(schema.sandboxWorkspaces.sessionId, sessionId))
    .get();
  return row ? rowToWorkspace(row) : null;
}

export function createSandboxWorkspace(args: {
  name: string;
  description?: string;
  templateId?: SandboxTemplateId;
  locale?: "vi" | "en";
}): SandboxWorkspaceRecord {
  const db = getDb();
  const now = Date.now();
  const sessionId = createId("sbsess");
  const id = createId("sbw");
  const cleanName = args.name.trim().slice(0, 120) || "Python Workspace";

  db.insert(schema.chatSessions)
    .values({
      id: sessionId,
      kind: "sandbox",
      title: cleanName,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  let activeFile = "main.py";
  let openTabs: string[] = ["main.py"];
  const scope = { sessionId };

  if (args.templateId) {
    const tpl = getSandboxTemplate(args.templateId);
    for (const f of tpl.files) {
      writeSandboxFileText({ scope, relativePath: f.path, content: f.content });
    }
    saveSandboxNotebook(sessionId, tpl.notebookCells);
    activeFile = tpl.defaultEntry;
    openTabs = [tpl.defaultEntry];
  } else {
    const starterCode =
      args.locale === "en"
        ? [
            "# %% Setup",
            "import sys, time",
            "print(f'Python {sys.version.split()[0]} ready in Native Sandbox!')",
            "",
            "# %% Quick computation",
            "numbers = [i ** 2 for i in range(1, 11)]",
            "sum(numbers)",
            "",
          ].join("\n")
        : [
            "# %% Khởi tạo",
            "import sys, time",
            "print(f'Python {sys.version.split()[0]} đã sẵn sàng trong Native Sandbox!')",
            "",
            "# %% Tính toán nhanh",
            "numbers = [i ** 2 for i in range(1, 11)]",
            "sum(numbers)",
            "",
          ].join("\n");
    writeSandboxFileText({ scope, relativePath: "main.py", content: starterCode });
  }

  const row = {
    id,
    sessionId,
    name: cleanName,
    description: (args.description ?? "").trim().slice(0, 400),
    pythonExecutable: "",
    venvPath: "",
    activeFile,
    openTabsJson: JSON.stringify(openTabs),
    breakpointsJson: "{}",
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.sandboxWorkspaces).values(row).run();
  return rowToWorkspace(row);
}

export function updateSandboxWorkspace(args: {
  id: string;
  name?: string;
  description?: string;
  pythonExecutable?: string;
  venvPath?: string;
  activeFile?: string;
  openTabs?: string[];
  breakpoints?: Record<string, number[]>;
}): SandboxWorkspaceRecord | null {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.sandboxWorkspaces)
    .where(eq(schema.sandboxWorkspaces.id, args.id))
    .get();
  if (!existing) return null;

  const now = Date.now();
  const patch: Partial<typeof schema.sandboxWorkspaces.$inferInsert> = {
    updatedAt: now,
  };
  if (args.name !== undefined) patch.name = args.name.trim().slice(0, 120) || existing.name;
  if (args.description !== undefined) patch.description = args.description.trim().slice(0, 400);
  if (args.pythonExecutable !== undefined) patch.pythonExecutable = args.pythonExecutable;
  if (args.venvPath !== undefined) patch.venvPath = args.venvPath;
  if (args.activeFile !== undefined) patch.activeFile = args.activeFile;
  if (args.openTabs !== undefined) patch.openTabsJson = JSON.stringify(args.openTabs.slice(0, 30));
  if (args.breakpoints !== undefined) patch.breakpointsJson = JSON.stringify(args.breakpoints);

  db.update(schema.sandboxWorkspaces)
    .set(patch)
    .where(eq(schema.sandboxWorkspaces.id, args.id))
    .run();

  if (args.name) {
    db.update(schema.chatSessions)
      .set({ title: patch.name, updatedAt: now })
      .where(eq(schema.chatSessions.id, existing.sessionId))
      .run();
  }

  return getSandboxWorkspaceById(args.id);
}

export function updateWorkspaceInterpreterBySession(
  sessionId: string,
  pythonExecutable: string,
  venvPath?: string
): void {
  const db = getDb();
  const existing = db
    .select({ id: schema.sandboxWorkspaces.id })
    .from(schema.sandboxWorkspaces)
    .where(eq(schema.sandboxWorkspaces.sessionId, sessionId))
    .get();
  if (!existing) return;
  db.update(schema.sandboxWorkspaces)
    .set({
      pythonExecutable,
      ...(venvPath !== undefined ? { venvPath } : {}),
      updatedAt: Date.now(),
    })
    .where(eq(schema.sandboxWorkspaces.id, existing.id))
    .run();
}

export function deleteSandboxWorkspace(id: string): boolean {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.sandboxWorkspaces)
    .where(eq(schema.sandboxWorkspaces.id, id))
    .get();
  if (!existing) return false;

  db.delete(schema.sandboxWorkspaces).where(eq(schema.sandboxWorkspaces.id, id)).run();
  db.delete(schema.chatSessions).where(eq(schema.chatSessions.id, existing.sessionId)).run();
  clearWorkspaceMirrorCache(existing.sessionId);

  try {
    const dir = getPersistentWorkspaceDir(existing.sessionId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch {
    // non-fatal cleanup
  }
  return true;
}

export function getOrCreateDefaultSandboxWorkspace(locale: "vi" | "en" = "vi"): SandboxWorkspaceRecord {
  const all = listSandboxWorkspaces();
  if (all.length > 0) return all[0];
  return createSandboxWorkspace({
    name: locale === "en" ? "Python Lab" : "Python Lab",
    description:
      locale === "en"
        ? "High-speed native Python sandbox workspace"
        : "Không gian lập trình Python tốc độ cao",
    locale,
  });
}
