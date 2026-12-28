import { NextResponse } from "next/server";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  createSandboxSnapshot,
  deleteSandboxFile,
  getSandboxCapabilitiesStatus,
  getSandboxTemplate,
  listSandboxFiles,
  patchSandboxFileText,
  renameSandboxFile,
  sandboxFileActionSchema,
  sandboxScopeQuerySchema,
  saveSandboxNotebook,
  writeSandboxFileBuffer,
  writeSandboxFileText,
} from "@/features/sandbox/server";

export const GET = withApiHandler(async (req: Request) => {
  const url = new URL(req.url);
  const parsed = sandboxScopeQuerySchema.parse({
    sessionId: url.searchParams.get("sessionId") ?? "",
    projectId: url.searchParams.get("projectId") || undefined,
  });

  const files = listSandboxFiles(parsed);
  const capabilities = getSandboxCapabilitiesStatus();
  return NextResponse.json({ files, capabilities });
});

export const POST = withApiHandler(async (req: Request) => {
  const parsed = sandboxFileActionSchema.parse(await req.json());
  const scope = { sessionId: parsed.sessionId, projectId: parsed.projectId };

  if (parsed.action === "write") {
    if (parsed.createSnapshot) {
      try {
        createSandboxSnapshot({
          scope,
          label: `Before edit ${parsed.path}`.slice(0, 100),
          source: parsed.source ?? "user",
        });
      } catch {
        // non-fatal
      }
    }
    const file =
      parsed.encoding === "base64"
        ? writeSandboxFileBuffer({
            scope,
            relativePath: parsed.path,
            buffer: Buffer.from(parsed.content, "base64"),
          })
        : writeSandboxFileText({
            scope,
            relativePath: parsed.path,
            content: parsed.content,
          });
    return NextResponse.json({ file });
  }

  if (parsed.action === "patch") {
    if (parsed.createSnapshot) {
      try {
        createSandboxSnapshot({
          scope,
          label: `Before patch ${parsed.path}`.slice(0, 100),
          source: parsed.source ?? "user",
        });
      } catch {
        // non-fatal
      }
    }
    const file = patchSandboxFileText({
      scope,
      relativePath: parsed.path,
      edits: parsed.edits,
    });
    return NextResponse.json({ file });
  }

  if (parsed.action === "rename") {
    const file = renameSandboxFile({
      scope,
      oldPath: parsed.oldPath,
      newPath: parsed.newPath,
    });
    return NextResponse.json({ file });
  }

  if (parsed.action === "delete") {
    if (parsed.createSnapshot) {
      try {
        createSandboxSnapshot({
          scope,
          label: `Before delete ${parsed.path}`.slice(0, 100),
          source: "user",
        });
      } catch {
        // non-fatal
      }
    }
    const ok = deleteSandboxFile(scope, parsed.path);
    if (!ok) {
      throw new ApiError(404, "Sandbox file not found or cannot be deleted.");
    }
    return NextResponse.json({ ok: true });
  }

  // apply_template
  const tpl = getSandboxTemplate(parsed.templateId);
  const existing = listSandboxFiles(scope);
  if (existing.length > 0) {
    try {
      createSandboxSnapshot({
        scope,
        label: `Before template ${tpl.id}`,
        source: "auto",
      });
    } catch {
      // non-fatal
    }
  }
  for (const f of tpl.files) {
    writeSandboxFileText({ scope, relativePath: f.path, content: f.content });
  }
  saveSandboxNotebook(parsed.sessionId, tpl.notebookCells);
  return NextResponse.json({
    files: listSandboxFiles(scope),
    defaultEntry: tpl.defaultEntry,
    defaultOutputTab: tpl.defaultOutputTab,
    notebookCells: tpl.notebookCells,
  });
});
