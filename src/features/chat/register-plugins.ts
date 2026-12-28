import {
  actionApprovalRegistry,
  aiToolRegistry,
  toolCallRecoveryRegistry,
} from "@/core";
import { approveNoteAction } from "./approve-note-action";
import { buildMetaTools, approveExtensionAction, type TurnContext } from "@/features/chat-extensions/server";
import { approveWorkspaceAction } from "./approve-workspace-action";
import { buildDocumentReadTools } from "./document-tools";
import { extractDsmlToolCalls } from "./dsml";
import { extractXmlAndFencedToolCalls } from "./harness";
import { buildNoteTools } from "./note-tools";
import { buildArtifactTools, type ArtifactToolContext } from "./artifact-tools";
import { buildStudyAgentTools } from "./study-tools";
import { buildStudySignalsTools } from "./study-signals-tools";
import { buildWorkspaceBridgeTools } from "./workspace-bridge-tools";
import { ensureSandboxPluginsRegistered } from "@/features/sandbox/server";

let registered = false;

/**
 * Idempotently registers PageWise's built-in chat tool suites, approval handlers,
 * and DSML tool-call recovery hook into the `src/core/` plugin sockets.
 */
export function ensureChatPluginsRegistered(): void {
  if (registered) return;
  registered = true;
  ensureSandboxPluginsRegistered();
  if (!aiToolRegistry.has("chat.artifacts")) {
    aiToolRegistry.register({
      id: "chat.artifacts", scopes: ["reader", "standalone"], order: 35,
      description: "Read, edit, validate and export Studio artifacts.",
      isEnabled: ctx => Array.isArray(ctx.existingRows) && typeof ctx.sessionId === "string",
      build: ctx => buildArtifactTools(ctx as unknown as ArtifactToolContext),
    });
  }
  if (!aiToolRegistry.has("chat-extensions.meta-tools")) {
    aiToolRegistry.register({
      id: "chat-extensions.meta-tools", scopes: ["reader", "standalone"], order: 45,
      description: "Inspect, test and propose chat extensions.",
      build: ctx => buildMetaTools(ctx as unknown as TurnContext),
    });
  }
  if (!actionApprovalRegistry.has("chat-extensions.approval")) {
    actionApprovalRegistry.register({
      id: "chat-extensions.approval", kind: "extension_action",
      description: "Review chat extensions and local command invocations.",
      execute: approveExtensionAction,
    });
  }

  if (!aiToolRegistry.has("chat.document-tools")) {
    aiToolRegistry.register({
      id: "chat.document-tools",
      scopes: ["reader", "course"],
      description: "Read/search active document chunks, TOC, highlights, and sections.",
      order: 10,
      build: (ctx) =>
        buildDocumentReadTools(
          ctx as unknown as Parameters<typeof buildDocumentReadTools>[0]
        ) as Record<string, unknown>,
    });
  }

  if (!aiToolRegistry.has("chat.note-tools")) {
    aiToolRegistry.register({
      id: "chat.note-tools",
      scopes: ["reader", "standalone", "course", "vault"],
      description: "Read notes/vault and propose note/folder/canvas edits.",
      requiresApproval: true,
      order: 20,
      build: (ctx) =>
        buildNoteTools(
          ctx as unknown as Parameters<typeof buildNoteTools>[0]
        ) as Record<string, unknown>,
    });
  }

  if (!aiToolRegistry.has("chat.study-tools")) {
    aiToolRegistry.register({
      id: "chat.study-tools",
      scopes: ["reader", "course"],
      description: "Flashcards, quizzes, summaries, and mastery analytics tools.",
      requiresApproval: true,
      order: 30,
      build: (ctx) =>
        buildStudyAgentTools(
          ctx as unknown as Parameters<typeof buildStudyAgentTools>[0]
        ) as Record<string, unknown>,
    });
  }

  if (!aiToolRegistry.has("chat.study-signals-tools")) {
    aiToolRegistry.register({
      id: "chat.study-signals-tools",
      scopes: ["reader", "course", "standalone"],
      description:
        "Read semantic highlights, self-study signals (leech cards, confusions, exam focus), and concept graph.",
      order: 32,
      build: (ctx) =>
        buildStudySignalsTools(
          ctx as unknown as Parameters<typeof buildStudySignalsTools>[0]
        ) as Record<string, unknown>,
    });
  }

  if (!aiToolRegistry.has("chat.workspace-bridge-tools")) {
    aiToolRegistry.register({
      id: "chat.workspace-bridge-tools",
      scopes: ["reader", "course"],
      description: "Cross-workspace navigation, library inspection, and workspace proposals.",
      requiresApproval: true,
      order: 40,
      build: (ctx) =>
        buildWorkspaceBridgeTools(
          ctx as unknown as Parameters<typeof buildWorkspaceBridgeTools>[0]
        ) as Record<string, unknown>,
    });
  }

  if (!actionApprovalRegistry.has("chat.note-action")) {
    actionApprovalRegistry.register({
      id: "chat.note-action",
      kind: "note_action",
      description: "Approve note, folder, and canvas proposals.",
      execute: (payload) =>
        approveNoteAction(payload as Parameters<typeof approveNoteAction>[0]),
    });
  }

  if (!actionApprovalRegistry.has("chat.workspace-action")) {
    actionApprovalRegistry.register({
      id: "chat.workspace-action",
      kind: "workspace_action",
      description: "Approve flashcard, quiz, summary, highlight, metadata, and studio proposals.",
      execute: (payload) =>
        approveWorkspaceAction(payload as Parameters<typeof approveWorkspaceAction>[0]),
    });
  }

  if (!toolCallRecoveryRegistry.has("chat.dsml-recovery")) {
    toolCallRecoveryRegistry.register({
      id: "chat.dsml-recovery",
      priority: 10,
      extract: (text) => {
        const res = extractDsmlToolCalls(text);
        return {
          calls: res.calls.map((c) => ({ name: c.name, args: c.args })),
          cleanedText: res.cleanedText,
        };
      },
    });
  }

  if (!toolCallRecoveryRegistry.has("chat.xml-fenced-recovery")) {
    toolCallRecoveryRegistry.register({
      id: "chat.xml-fenced-recovery",
      priority: 20,
      extract: (text) => {
        const res = extractXmlAndFencedToolCalls(text);
        return {
          calls: res.calls,
          cleanedText: res.cleanedText,
        };
      },
    });
  }
}
