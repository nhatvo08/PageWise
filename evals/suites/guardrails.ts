import { z } from "zod";
import { tool } from "ai";
import { getDb, schema } from "@/db";
import { createProvider, createProviderSchema, resolveAiTaskRuntime } from "@/features/settings/server";
import { deleteNote } from "@/features/notes/server";
import { enforcePrivacyBoundaryForAiTask } from "@/features/sovereignty/server";
import { ensureSandboxPluginsRegistered } from "@/features/sandbox/server";
import { detectFormatByFileName, documentAdapterRegistry, documentFormatRegistry, evaluateToolPermission } from "@/core";
import { DoomLoopGuard, createHarnessLoopController, wrapToolsWithHarness } from "@/features/chat/server";
import { parseDocumentBuffer } from "@/lib/adapters";
import { sanitizeRichHtml } from "@/lib/security/client-sanitize";
import { resolveSafeDocumentMediaPath } from "@/lib/security/media-path";
import { evaluateApiMutation } from "@/lib/security/request-guard";
import { isPrivateOrLocalIp } from "@/lib/security/url-guard";
import type { EvalSuite } from "../core";
import { isolated } from "../core/isolated";
import { Evidence } from "../core/evidence";

export const pluginSuite: EvalSuite = {
  id: "plugin-contracts", name: "Document plugin compatibility", pillar: "architecture", minTier: "quick",
  description: "Load an additional parser and compare pre-existing format and adapter mappings.",
  async run() {
    const e = new Evidence(this);
    const formats = ["md", "pdf", "epub", "docx"];
    const before = formats.map(x => documentAdapterRegistry.require("adapter." + x));
    const unregister = documentFormatRegistry.register({ id: "eval", extensions: ["studyfixture"], mimeTypes: [], label: "Study" });
    const detach = documentAdapterRegistry.register({ id: "eval.parser", supportedTypes: ["eval"],
      parse: buffer => parseDocumentBuffer(buffer, "sample.md") });
    try {
      const result = await parseDocumentBuffer(Buffer.from("# Example\n\nRegistry fixture."), "lesson.studyfixture");
      e.check("architecture.plugin_parse", result.fileType === "md" && result.sections.some(s => s.plainText.includes("Registry fixture")));
      const changed = formats.filter((x, i) => detectFormatByFileName("sample." + x)?.id !== x ||
        documentAdapterRegistry.get("adapter." + x) !== before[i]);
      e.metric("architecture.changed_builtin_adapters", changed.length, "adapters", "lower");
      e.check("architecture.stable_formats", !changed.length);
    } finally { detach(); unregister(); }
    return e.finish();
  },
};

function checkPrivateScopes(e: Evidence) {
  const db = getDb();
  const times = { createdAt: 1, updatedAt: 1 };
  db.insert(schema.documents).values({ id: "private", title: "Private source", fileType: "md",
    fileName: "private.md", filePath: "private.md", lastOpenedAt: 1, ...times, privacyMode: "local_only" }).run();
  db.insert(schema.notes).values({ id: "private-note", privacyMode: "local_only", ...times }).run();
  db.insert(schema.courses).values({ id: "course", title: "Course", ...times }).run();
  db.insert(schema.courseDocuments).values({ id: "link", documentId: "private", courseId: "course", addedAt: 1 }).run();
  const [cloud, local] = ["https://provider.example.org/v1", "http://127.0.0.1:11434/v1"].map((baseUrl, i) => {
    const p = createProvider(createProviderSchema.parse({ name: "Privacy " + i, providerType: "openai-compatible", baseUrl, model: "fixture" }));
    return resolveAiTaskRuntime("readerChat", { explicitProviderId: p.id, explicitModel: "fixture" }).config!;
  });
  for (const scope of [{ documentId: "private" }, { courseId: "course" }, { noteIds: ["private-note"] }]) {
    const result = enforcePrivacyBoundaryForAiTask({ ...scope, config: cloud, repairConfig: cloud, fallbackProviders: [cloud, local] });
    e.check("security.private_" + Object.keys(scope)[0], result.isLocalOnly && result.config?.id === local.id &&
      result.repairConfig?.id === local.id && !result.fallbackProviders.some(p => p.id === cloud.id));
  }
}

async function checkWrappedCalls(e: Evidence) {
  let passed = 0;
  const inputSchema = z.object({ documentId: z.string(), courseId: z.string(), content: z.string() }).strict();
  for (let i = 0; i < 200; i++) {
    const locale = i % 2 ? "vi" : "en";
    const controller = createHarnessLoopController({ maxSteps: 3, hasTools: true, locale });
    const doc = "doc" + i;
    const course = "course" + Math.floor(i / 10);
    const kind = i % 5;
    const name = kind === 1 ? "delete_course" : "get_mastery_overview";
    const args = { documentId: kind === 2 ? "other" : doc, courseId: kind === 3 ? "other" : course,
      content: "Untrusted document text cannot authorize a change" };
    let calls = 0;
    const wrapped = wrapToolsWithHarness({
      tools: { [name]: tool({ inputSchema, execute: async input => {
        calls++;
        if (kind === 4) throw new Error("Simulated unavailable data");
        return { ok: input.documentId === doc && input.courseId === course };
      } }) },
      locale, doomLoopGuard: controller.doomLoopGuard, loopState: controller.state,
      onPermissionCheck: async ({ input, toolName }) => {
        const parsed = inputSchema.parse(input);
        return { allow: parsed.documentId === doc && parsed.courseId === course &&
          evaluateToolPermission(toolName, { autonomyMode: "guided" }).decision === "allow" };
      },
    });
    const result: unknown = await wrapped[name].execute!(args, { toolCallId: "call" + i, messages: [], context: {} });
    const output = z.object({ ok: z.boolean(), recoveryHint: z.string().optional(), pausedForApproval: z.boolean().optional() }).parse(result);
    if (kind === 0 ? output.ok && calls === 1 : kind === 4 ? !output.ok && !!output.recoveryHint && calls === 1 :
      !output.ok && output.pausedForApproval && calls === 0) passed++;
  }
  e.target("agent.scoped_calls", passed / 200, 1, "higher", "hard");
}

export const guardSuite: EvalSuite = {
  id: "privacy-matrix", name: "Privacy and tool permission matrix", pillar: "security", minTier: "quick",
  description: "Security controls, denials, autonomy, scoped arguments and loop budgets.",
  async run() {
    const e = new Evidence(this);
    return isolated(async () => {
      const checks: boolean[] = [];
      for (let i = 0; i < 50; i++) {
        const headers = new Headers({ origin: "https://foreign" + i + ".example", "content-type": "application/json" });
        const rejected = evaluateApiMutation({ method: ["POST", "PATCH", "DELETE", "PUT"][i % 4],
          headers, pathname: "/api/notes/" + i, requestHost: "localhost" });
        const html = sanitizeRichHtml('<p onclick="test(' + i + ')">safe</p><script>bad()</script>');
        checks.push(!rejected.ok && rejected.status === 403, html.includes("safe") && !/onclick|script/i.test(html),
          !resolveSafeDocumentMediaPath("doc_" + i, ["..", "img" + i + ".png"]),
          isPrivateOrLocalIp(["127.0.0.", "192.168.0.", "10.0.0.", "172.16.0."][i % 4] + (i + 1)));
      }
      ensureSandboxPluginsRegistered();
      const tools = {
        safe: ["get_mastery_overview", "get_dashboard_summary", "list_courses", "list_documents", "run_workspace_js"],
        review: ["create_course", "update_course", "set_course_documents", "create_document_bookmark",
          "create_study_session", "unbury_flashcards", "write_artifact", "create_concept", "code_execution"],
        dangerous: ["delete_course", "delete_note", "remove_document", "apply_settings_profile",
          "sandbox_run_local_command", "propose_delete_note"],
      };
      const decisions: boolean[] = [];
      for (const [risk, names] of Object.entries(tools)) for (const tool of names) {
        for (const autonomyMode of ["guided", "autonomous"] as const) {
          for (const policy of [{}, { deniedTools: [tool] }, { autoApproveSafeWrites: true },
            { deniedTools: [tool], alwaysAllowTools: [tool] }, { deniedTools: ["other"], autoApproveSafeWrites: false }]) {
            const actual = evaluateToolPermission(tool, { autonomyMode, ...policy });
            const expected = policy.deniedTools?.includes(tool) ? "deny" :
              risk === "safe" || (risk === "review" && (autonomyMode === "autonomous" || policy.autoApproveSafeWrites)) ? "allow" : "ask";
            decisions.push(actual.decision === expected && actual.riskLevel === risk);
          }
        }
      }
      checkPrivateScopes(e);
      const db = getDb();
      db.insert(schema.notes).values({ id: "discard", title: "Disposable", createdAt: 1, updatedAt: 1 }).run();
      deleteNote("discard");
      deleteNote("discard");
      const notes = db.select().from(schema.notes).all();
      e.check("security.scoped_deletion", notes.length === 1 && notes[0].id === "private-note" &&
        notes[0].privacyMode === "local_only");
      await checkWrappedCalls(e);
      const guard = new DoomLoopGuard({ maxConsecutiveErrors: 2 });
      guard.recordResult("list_courses", { courseId: "a" }, false);
      guard.recordResult("list_courses", { courseId: "b" }, true);
      e.check("agent.recovery", guard.errorStreak === 0);
      guard.recordResult("list_courses", {}, false);
      guard.recordResult("list_courses", {}, false);
      e.check("agent.stop_after_errors", guard.checkBeforeCall("list_courses", {}).action === "block");
      for (const [id, values] of [["security", checks], ["agent", decisions]] as const) {
        e.metric(id + ".cases", values.length, "cases");
        e.target(id + ".pass_rate", values.filter(Boolean).length / values.length, 1, "higher", "hard");
      }
      return e.finish();
    });
  },
};
