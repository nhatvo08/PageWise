import fs from "fs";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { resolveSandboxFileRecord } from "@/features/sandbox/server";
import type { ApprovalDiffPreview } from "@/core";

function toStringField(rec: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const val = rec[k];
    if (typeof val === "string" && val.length > 0) return val;
  }
  return undefined;
}

function buildCommandPrefixPattern(command: string): string {
  const tokens = command.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "*";
  if (tokens.length === 1) return `${tokens[0]}*`;
  return `${tokens[0]} ${tokens[1]}*`;
}

function buildUrlOriginPattern(rawUrl: string): string | undefined {
  try {
    const u = new URL(rawUrl);
    return `${u.origin}/*`;
  } catch {
    return undefined;
  }
}

export function buildApprovalDiffPreview(args: {
  toolName: string;
  input: unknown;
  sessionId?: string;
  projectId?: string | null;
  locale: "vi" | "en";
}): ApprovalDiffPreview | undefined {
  const { toolName, input, locale } = args;
  const isVi = locale === "vi";
  if (!input || typeof input !== "object") return undefined;
  const rec = input as Record<string, unknown>;

  // 1. Local shell / sandbox command preview
  if (toolName === "sandbox_run_local_command" || toolName.startsWith("custom_cli_")) {
    const command = toStringField(rec, "command", "cmd") || "";
    const cwd = toStringField(rec, "cwd", "workingDirectory");
    const argPattern = command ? buildCommandPrefixPattern(command) : undefined;
    return {
      kind: "command",
      title: isVi ? "Thực thi lệnh cục bộ" : "Run local command",
      command,
      cwd,
      summary: command.slice(0, 140),
      suggestedRule: argPattern
        ? {
            toolPattern: toolName,
            argPattern,
            label: `${toolName}(${argPattern})`,
          }
        : { toolPattern: toolName, label: toolName },
    };
  }

  const filePreview = fileDiffPreview(args, rec, isVi);
  if (filePreview) return filePreview;

  // 4. Note create / update / delete diff
  if (toolName.includes("note") && (toStringField(rec, "content", "markdown", "noteId", "title"))) {
    const noteId = toStringField(rec, "noteId", "id");
    const title = toStringField(rec, "title") || noteId || "Note";
    const after = toStringField(rec, "content", "markdown") ?? "";
    let before = "";
    if (noteId) {
      try {
        const row = getDb()
          .select({ content: schema.notes.content, title: schema.notes.title })
          .from(schema.notes)
          .where(eq(schema.notes.id, noteId))
          .get();
        if (row?.content) before = row.content.slice(0, 16_000);
      } catch {
        // ignore
      }
    }
    if (before || after) {
      return {
        kind: "text-diff",
        title: isVi ? `Thay đổi ghi chú: ${title}` : `Note change: ${title}`,
        targetPath: title,
        before,
        after: after.slice(0, 16_000),
        suggestedRule: { toolPattern: toolName, label: toolName },
      };
    }
  }

  // 5. External URL / HTTP preview
  const url = toStringField(rec, "url");
  if (url) {
    const originPattern = buildUrlOriginPattern(url);
    return {
      kind: "http",
      title: isVi ? `Truy cập URL bên ngoài` : `External URL access`,
      url,
      method: toStringField(rec, "method") || "GET",
      summary: url.slice(0, 160),
      suggestedRule: originPattern
        ? {
            toolPattern: toolName,
            argPattern: originPattern,
            label: `${toolName}(${originPattern})`,
          }
        : { toolPattern: toolName, label: toolName },
    };
  }

  // 6. Generic structured fallback
  const labelTarget = toStringField(rec, "title", "name", "profileId", "courseId", "documentId");
  return {
    kind: "structured",
    title: labelTarget ? `${toolName}: ${labelTarget}` : toolName,
    summary: labelTarget,
    suggestedRule: { toolPattern: toolName, label: toolName },
  };
}

function fileDiffPreview(
  { toolName, sessionId, projectId }: Parameters<typeof buildApprovalDiffPreview>[0],
  rec: Record<string, unknown>, isVi: boolean
): ApprovalDiffPreview | undefined {
  // 2. Sandbox file write / edit diff
  if (
    (toolName === "sandbox_write_file" || toolName === "sandbox_edit_file") &&
    sessionId
  ) {
    const relativePath = toStringField(rec, "relativePath", "path");
    const after = toStringField(rec, "content", "newContent", "replacement");
    if (relativePath && after !== undefined) {
      let before = "";
      try {
        const existing = resolveSandboxFileRecord(
          { sessionId, projectId: projectId ?? null },
          relativePath
        );
        if (existing && fs.existsSync(existing.fullPath)) {
          before = fs.readFileSync(existing.fullPath, "utf8").slice(0, 16_000);
        }
      } catch {
        // treat as new file
      }
      return {
        kind: "text-diff",
        title: before
          ? isVi
            ? `Sửa tệp sandbox: ${relativePath}`
            : `Edit sandbox file: ${relativePath}`
          : isVi
            ? `Tạo tệp sandbox: ${relativePath}`
            : `Create sandbox file: ${relativePath}`,
        targetPath: relativePath,
        before,
        after: after.slice(0, 16_000),
        suggestedRule: {
          toolPattern: toolName,
          argPattern: "*",
          label: `${toolName}(*)`,
        },
      };
    }
  }

  // 3. Artifact write diff
  if (toolName === "write_artifact" && sessionId) {
    const artifactKey = toStringField(rec, "artifactKey", "key", "title");
    const after = toStringField(rec, "content");
    if (artifactKey && after !== undefined) {
      let before = "";
      try {
        const latest = getDb()
          .select({ content: schema.chatArtifactRevisions.content })
          .from(schema.chatArtifactRevisions)
          .where(
            and(
              eq(schema.chatArtifactRevisions.sessionId, sessionId),
              eq(schema.chatArtifactRevisions.artifactKey, artifactKey)
            )
          )
          .orderBy(desc(schema.chatArtifactRevisions.version))
          .get();
        if (latest?.content) before = latest.content.slice(0, 16_000);
      } catch {
        // new artifact
      }
      return {
        kind: "text-diff",
        title: isVi ? `Cập nhật Artifact: ${artifactKey}` : `Update Artifact: ${artifactKey}`,
        targetPath: artifactKey,
        before,
        after: after.slice(0, 16_000),
        suggestedRule: { toolPattern: "write_artifact", label: "write_artifact" },
      };
    }
  }
}
