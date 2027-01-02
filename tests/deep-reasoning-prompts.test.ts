import { describe, expect, it } from "vitest";
import {
  buildCoreDeepReasoningDirective,
  buildDeepEcosystemSystemPrompt,
} from "@/features/chat";
import {
  buildChatSystemPrompt,
  buildWorkspaceHarnessPromptHint,
} from "@/features/chat/server";
import { buildCourseChatSystemPrompt } from "@/features/courses/server";
import {
  listBuiltInAssistants,
  resolveBuiltInAssistant,
} from "@/features/standalone-chat";
import { buildStandaloneSystemPrompt } from "@/features/standalone-chat/server";

const ALL_ELEVEN_DOMAINS = [
  "documents",
  "notes",
  "study_fsrs",
  "concepts_mastery",
  "courses",
  "library_ingestion",
  "dashboard_sessions",
  "sandbox",
  "artifacts",
  "settings_automation",
  "navigation_ui",
] as const;

describe("Deep Reasoning & Full PageWise Ecosystem Prompts", () => {
  it("keeps full-power Global/Preset system prompts strictly within the 4000-char UI limit for vi and en", () => {
    for (const locale of ["vi", "en"] as const) {
      const prompt = buildDeepEcosystemSystemPrompt(locale);
      expect(prompt.length).toBeGreaterThan(1800);
      expect(prompt.length).toBeLessThanOrEqual(4000);

      // Must cover all 11 PageWise workspace domains + key harness capabilities
      for (const domain of ALL_ELEVEN_DOMAINS) {
        expect(prompt).toContain(domain);
      }
      expect(prompt).toContain("discover_workspace_tools");
      expect(prompt).toContain("update_task_plan");
      expect(prompt).toContain("delegate_subagents");
      expect(prompt).toContain("run_workspace_python");
      expect(prompt).toContain("write_artifact");
      expect(prompt).toContain("propose_create_note");
    }
  });

  it("injects lean KV-cache-friendly deep reasoning directives into Standalone, Reader, and Course prompts", () => {
    for (const locale of ["vi", "en"] as const) {
      const standaloneCore = buildCoreDeepReasoningDirective(locale, "standalone");
      expect(standaloneCore.length).toBeLessThan(1600);

      const standalonePrompt = buildStandaloneSystemPrompt({
        locale,
        workspaceToolsEnabled: true,
      });
      expect(standalonePrompt).toContain(standaloneCore);

      const readerPrompt = buildChatSystemPrompt({
        locale,
        docTitle: "Linear Algebra Done Right",
        docAuthor: "Sheldon Axler",
        mode: "standard",
        learnerProfileBlock: "",
        tocBlock: "",
        contextBlock: "Excerpt",
        selectionBlock: "",
        userNotesBlock: "",
      });
      expect(readerPrompt).toContain(buildCoreDeepReasoningDirective(locale, "reader"));

      const coursePrompt = buildCourseChatSystemPrompt({
        courseTitle: "Algorithms",
        locale,
        mode: "standard",
        profileBlock: "",
        docCatalog: "1. CLRS",
        numberedContextBlock: "[1] Graph search",
      });
      expect(coursePrompt).toContain(buildCoreDeepReasoningDirective(locale, "course"));
    }
  });

  it("upgrades Workspace Harness hint to guide dynamic 11-domain unlocking, sandbox checks, and subagents", () => {
    for (const locale of ["vi", "en"] as const) {
      const hint = buildWorkspaceHarnessPromptHint({
        locale,
        autonomyMode: "guided",
        activatedDomains: ["documents", "notes"],
        totalToolCount: 72,
      });
      for (const domain of ALL_ELEVEN_DOMAINS) {
        expect(hint).toContain(domain);
      }
      expect(hint).toContain("discover_workspace_tools");
      expect(hint).toContain("delegate_subagents");
      expect(hint).toContain("run_workspace_python");
      expect(hint).toContain("navigate_workspace_route");
    }
  });

  it("registers the Deep Ecosystem Reasoner built-in assistant preset with full runtime capabilities", () => {
    for (const locale of ["vi", "en"] as const) {
      const all = listBuiltInAssistants(locale);
      expect(all.some((a) => a.id === "deep-architect")).toBe(true);

      const preset = resolveBuiltInAssistant("deep-architect", locale);
      expect(preset).not.toBeNull();
      expect(preset!.isBuiltIn).toBe(true);
      expect(preset!.systemPrompt).toBe(buildDeepEcosystemSystemPrompt(locale));
      expect(preset!.defaultRuntime).toEqual({
        workspaceTools: true,
        webSearch: true,
        urlContext: true,
        codeExecution: true,
        reasoningEffort: "high",
      });
      expect(preset!.starterPrompts.length).toBeGreaterThanOrEqual(3);
    }
  });
});
