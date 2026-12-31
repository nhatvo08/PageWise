import fs from "fs";
import path from "path";
import { tool } from "ai";
import { z } from "zod";
import { getChatWorkspacesDir } from "@/lib/chat-files/workspace-file-storage";
import {
  createSandboxSnapshot,
  deleteSandboxFile,
  listSandboxFiles,
  normalizeSandboxRelativePath,
  resolveSandboxFileRecord,
  writeSandboxFileBuffer,
  type SandboxScope,
} from "@/features/sandbox/server";
import type { SubagentFileDiff } from "@/core";
import { getSubagentRun, updateSubagentRun } from "./subagent-store";

const MAX_BRANCH_FILES = 60;
const MAX_BRANCH_FILE_BYTES = 2 * 1024 * 1024;
const MAX_DIFF_PREVIEW_CHARS = 12_000;

function getBranchRootDir(branchId: string): string {
  const safe = branchId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safe) throw new Error("Invalid sandbox branch ID.");
  const root = path.resolve(getChatWorkspacesDir(), ".subagent-branches", safe);
  fs.mkdirSync(root, { recursive: true });
  return root;
}

function resolveBranchFilePath(branchId: string, relativePath: string): {
  relPath: string;
  fullPath: string;
} {
  const relPath = normalizeSandboxRelativePath(relativePath);
  const root = getBranchRootDir(branchId);
  const fullPath = path.resolve(root, relPath);
  if (!fullPath.startsWith(root + path.sep) && fullPath !== root) {
    throw new Error("Sandbox branch path traversal blocked.");
  }
  return { relPath, fullPath };
}

function walkBranchFiles(rootDir: string, prefix = ""): string[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkBranchFiles(full, rel));
    } else if (entry.isFile()) {
      results.push(rel);
    }
  }
  return results.sort();
}

/**
 * Clones the parent session's sandbox files into an isolated filesystem branch
 * so a `coder` subagent can read, write, and edit freely without mutating the parent workspace.
 */
export function cloneSessionSandboxForSubagent(args: {
  scope: SandboxScope;
  branchId: string;
}): { branchId: string; clonedCount: number } {
  const branchRoot = getBranchRootDir(args.branchId);
  const sessionFiles = listSandboxFiles(args.scope)
    .filter((f) => f.scope === "session")
    .slice(0, MAX_BRANCH_FILES);

  let clonedCount = 0;
  for (const file of sessionFiles) {
    const resolved = resolveSandboxFileRecord(args.scope, file.relativePath);
    if (!resolved || !fs.existsSync(resolved.fullPath)) continue;
    const stat = fs.statSync(resolved.fullPath);
    if (stat.size > MAX_BRANCH_FILE_BYTES) continue;
    const target = resolveBranchFilePath(args.branchId, file.relativePath).fullPath;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(resolved.fullPath, target);
    clonedCount += 1;
  }

  // Write baseline manifest so deletions can be accurately distinguished
  const metaPath = path.join(branchRoot, ".pw_branch_baseline.json");
  fs.writeFileSync(
    metaPath,
    JSON.stringify(sessionFiles.map((f) => f.relativePath)),
    "utf8"
  );

  return { branchId: args.branchId, clonedCount };
}

export function buildIsolatedSandboxCoderTools(args: {
  branchId: string;
  locale: "vi" | "en";
}) {
  const isVi = args.locale === "vi";
  return {
    subagent_sandbox_list: tool({
      description: isVi
        ? "Liệt kê các tệp trong bản sao sandbox cô lập của sub-agent."
        : "List files inside the subagent's isolated sandbox branch.",
      inputSchema: z.object({}),
      execute: async () => {
        const root = getBranchRootDir(args.branchId);
        const files = walkBranchFiles(root).filter((f) => f !== ".pw_branch_baseline.json");
        return { ok: true, files };
      },
    }),

    subagent_sandbox_read: tool({
      description: isVi
        ? "Đọc nội dung văn bản của một tệp trong bản sao sandbox cô lập."
        : "Read text content of a file inside the isolated sandbox branch.",
      inputSchema: z.object({
        relativePath: z.string().min(1).max(240),
      }),
      execute: async ({ relativePath }) => {
        const { relPath, fullPath } = resolveBranchFilePath(args.branchId, relativePath);
        if (!fs.existsSync(fullPath)) {
          return { ok: false, error: `File not found: ${relPath}` };
        }
        const content = fs.readFileSync(fullPath, "utf8").slice(0, 64_000);
        return { ok: true, relativePath: relPath, content };
      },
    }),

    subagent_sandbox_write: tool({
      description: isVi
        ? "Tạo mới hoặc ghi đè một tệp trong bản sao sandbox cô lập (không ảnh hưởng bản chính cho tới khi được duyệt gộp diff)."
        : "Create or update a file inside the isolated sandbox branch (parent workspace stays untouched until diff approval).",
      inputSchema: z.object({
        relativePath: z.string().min(1).max(240),
        content: z.string().max(500_000),
      }),
      execute: async ({ relativePath, content }) => {
        const { relPath, fullPath } = resolveBranchFilePath(args.branchId, relativePath);
        if (relPath === ".pw_branch_baseline.json") {
          return { ok: false, error: "Reserved metadata file." };
        }
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, content, "utf8");
        return { ok: true, relativePath: relPath, bytes: Buffer.byteLength(content, "utf8") };
      },
    }),

    subagent_sandbox_delete: tool({
      description: isVi
        ? "Xóa một tệp trong bản sao sandbox cô lập."
        : "Delete a file inside the isolated sandbox branch.",
      inputSchema: z.object({
        relativePath: z.string().min(1).max(240),
      }),
      execute: async ({ relativePath }) => {
        const { relPath, fullPath } = resolveBranchFilePath(args.branchId, relativePath);
        if (!fs.existsSync(fullPath)) {
          return { ok: false, error: `File not found: ${relPath}` };
        }
        fs.unlinkSync(fullPath);
        return { ok: true, deleted: relPath };
      },
    }),
  };
}

/**
 * Computes structured diffs (`added | modified | deleted`) between the isolated branch
 * and the parent session's sandbox files.
 */
export function computeSubagentSandboxDiffs(args: {
  scope: SandboxScope;
  branchId: string;
}): SubagentFileDiff[] {
  const root = getBranchRootDir(args.branchId);
  const branchFiles = walkBranchFiles(root).filter((f) => f !== ".pw_branch_baseline.json");
  const branchSet = new Set(branchFiles);

  const parentFiles = listSandboxFiles(args.scope).filter((f) => f.scope === "session");
  const parentMap = new Map(parentFiles.map((f) => [f.relativePath, f]));

  const diffs: SubagentFileDiff[] = [];

  for (const relPath of branchFiles) {
    const branchFull = resolveBranchFilePath(args.branchId, relPath).fullPath;
    const afterBuf = fs.readFileSync(branchFull);
    const parentEntry = parentMap.get(relPath);
    if (!parentEntry) {
      diffs.push({
        relativePath: relPath,
        status: "added",
        before: "",
        after: afterBuf.toString("utf8").slice(0, MAX_DIFF_PREVIEW_CHARS),
        sizeDelta: afterBuf.length,
      });
      continue;
    }

    const parentResolved = resolveSandboxFileRecord(args.scope, relPath);
    const beforeBuf =
      parentResolved && fs.existsSync(parentResolved.fullPath)
        ? fs.readFileSync(parentResolved.fullPath)
        : Buffer.alloc(0);

    if (!beforeBuf.equals(afterBuf)) {
      diffs.push({
        relativePath: relPath,
        status: "modified",
        before: beforeBuf.toString("utf8").slice(0, MAX_DIFF_PREVIEW_CHARS),
        after: afterBuf.toString("utf8").slice(0, MAX_DIFF_PREVIEW_CHARS),
        sizeDelta: afterBuf.length - beforeBuf.length,
      });
    }
  }

  for (const pFile of parentFiles) {
    if (!branchSet.has(pFile.relativePath)) {
      const parentResolved = resolveSandboxFileRecord(args.scope, pFile.relativePath);
      const beforeBuf =
        parentResolved && fs.existsSync(parentResolved.fullPath)
          ? fs.readFileSync(parentResolved.fullPath)
          : Buffer.alloc(0);
      diffs.push({
        relativePath: pFile.relativePath,
        status: "deleted",
        before: beforeBuf.toString("utf8").slice(0, MAX_DIFF_PREVIEW_CHARS),
        after: "",
        sizeDelta: -beforeBuf.length,
      });
    }
  }

  return diffs;
}

/**
 * Safely merges selected diffs from a subagent's isolated sandbox branch into
 * the parent session sandbox (creating a safety snapshot first!).
 */
export function applySubagentDiffsToSession(args: {
  subagentId: string;
  sessionId: string;
  projectId?: string | null;
  paths?: string[];
}): { ok: boolean; appliedPaths: string[]; error?: string } {
  const run = getSubagentRun(args.subagentId);
  if (!run || run.parentSessionId !== args.sessionId || !run.sandboxBranchId) {
    return { ok: false, appliedPaths: [], error: "Subagent branch not found for this session." };
  }
  const scope: SandboxScope = {
    sessionId: args.sessionId,
    projectId: args.projectId ?? null,
  };
  const diffs = computeSubagentSandboxDiffs({ scope, branchId: run.sandboxBranchId });
  const allowSet = args.paths?.length ? new Set(args.paths) : null;
  const targets = allowSet ? diffs.filter((d) => allowSet.has(d.relativePath)) : diffs;

  if (targets.length === 0) {
    return { ok: true, appliedPaths: [] };
  }

  // Always capture a safety sandbox snapshot before mutating parent files
  try {
    createSandboxSnapshot({
      scope,
      label: `Before subagent merge (${run.role})`.slice(0, 100),
      source: "auto",
    });
  } catch {
    // non-fatal
  }

  const appliedPaths: string[] = [];
  for (const diff of targets) {
    if (diff.status === "deleted") {
      deleteSandboxFile(scope, diff.relativePath);
      appliedPaths.push(diff.relativePath);
    } else {
      const { fullPath } = resolveBranchFilePath(run.sandboxBranchId, diff.relativePath);
      if (!fs.existsSync(fullPath)) continue;
      const buf = fs.readFileSync(fullPath);
      writeSandboxFileBuffer({ scope, relativePath: diff.relativePath, buffer: buf });
      appliedPaths.push(diff.relativePath);
    }
  }

  updateSubagentRun(run.id, { diffStatus: "applied", proposedDiffs: diffs });
  return { ok: true, appliedPaths };
}

export function discardSubagentDiffs(subagentId: string): boolean {
  const run = getSubagentRun(subagentId);
  if (!run) return false;
  if (run.sandboxBranchId) {
    try {
      const dir = getBranchRootDir(run.sandboxBranchId);
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // non-fatal
    }
  }
  updateSubagentRun(subagentId, { diffStatus: "discarded" });
  return true;
}
