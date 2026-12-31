import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import {
  composeComposerSkillInput,
  extractLeadingSkillTokens,
  formatWithSkillTokens,
  hasGrillMeToken,
  mergeUniqueSkillCommands,
  parseComposerSkillPills,
  stripActiveSlashToken,
} from "@/features/chat";
import {
  buildSlashCommandDirectivesBlock,
  listChatSkills,
} from "@/features/chat/server";
import { resolveEffectiveSlashCommands } from "@/features/standalone-chat";
import { expandSlashCommand } from "@/features/standalone-chat/hooks/useStandaloneSendHelpers";
import { courseCommands } from "@/features/courses/course-commands";

let tempDir = "";

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-grill-me-"));
  process.env.PAGEWISE_DATA_DIR = tempDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Skill tokens & composer pill parsing", () => {
  it("extracts multiple leading skill/command tokens while ignoring file paths", () => {
    const multi = extractLeadingSkillTokens(
      "/grill-me /document-writer Write a PRD for offline sync"
    );
    expect(multi.commands).toEqual(["/grill-me", "/document-writer"]);
    expect(multi.slugs).toEqual(["grill-me", "document-writer"]);
    expect(multi.body).toBe("Write a PRD for offline sync");

    const dedup = extractLeadingSkillTokens("/grill-me /GRILL-ME Explain this");
    expect(dedup.commands).toEqual(["/grill-me"]);
    expect(dedup.body).toBe("Explain this");

    const filePath = extractLeadingSkillTokens("/api/chat/stream returns 200");
    expect(filePath.commands).toEqual([]);
    expect(filePath.body).toBe("/api/chat/stream returns 200");
  });

  it("formats and merges skill pills cleanly", () => {
    expect(formatWithSkillTokens(["/grill-me", "document-writer"], "Build PRD")).toBe(
      "/grill-me /document-writer Build PRD"
    );
    expect(mergeUniqueSkillCommands(["/grill-me"], "/grill-me")).toEqual(["/grill-me"]);
    expect(mergeUniqueSkillCommands(["/grill-me"], "study-designer")).toEqual([
      "/grill-me",
      "/study-designer",
    ]);
    expect(hasGrillMeToken("/grill-me Build a note app")).toBe(true);
    expect(hasGrillMeToken("Build a note app")).toBe(false);
    expect(stripActiveSlashToken("Build app /doc")).toBe("Build app ");
  });

  it("commits known commands into pills on space and supports adding a second skill pill", () => {
    const known = new Set(["/grill-me", "/document-writer", "/plan"]);

    const typing = parseComposerSkillPills("/gr", known);
    expect(typing.attachedCommands).toEqual([]);
    expect(typing.draftText).toBe("/gr");
    expect(typing.slashQuery).toBe("gr");

    const committed = parseComposerSkillPills("/grill-me ", known);
    expect(committed.attachedCommands).toEqual(["/grill-me"]);
    expect(committed.draftText).toBe("");
    expect(committed.slashQuery).toBeNull();

    const addingSecond = parseComposerSkillPills("/grill-me /doc", known);
    expect(addingSecond.attachedCommands).toEqual(["/grill-me"]);
    expect(addingSecond.draftText).toBe("/doc");
    expect(addingSecond.slashQuery).toBe("doc");

    const combined = parseComposerSkillPills(
      "/grill-me /document-writer Design auth flow",
      known
    );
    expect(combined.attachedCommands).toEqual(["/grill-me", "/document-writer"]);
    expect(combined.draftText).toBe("Design auth flow");
    expect(combined.slashQuery).toBeNull();

    expect(composeComposerSkillInput(["/grill-me"], "")).toBe("/grill-me ");
    expect(composeComposerSkillInput(["/grill-me"], "Hello")).toBe("/grill-me Hello");
  });
});

describe("Built-in grill-me skill, backend directives & multi-surface integration", () => {
  it("seeds grill-me as a built-in skill with ask_user_question Antigravity instructions", () => {
    const skills = listChatSkills();
    const grillMe = skills.find((s) => s.slug === "grill-me");
    expect(grillMe).toBeDefined();
    expect(grillMe?.isBuiltIn).toBe(true);
    expect(grillMe?.enabled).toBe(true);
    expect(grillMe?.toolPresets.workspaceTools).toBe(true);
    expect(grillMe?.instructionsMarkdown).toContain("ask_user_question");
    expect(grillMe?.instructionsMarkdown).toContain("recommendedIndex");
  });

  it("builds hidden backend directives and auto-enables tools for /grill-me across all 3 surfaces", () => {
    for (const surface of ["standalone", "reader", "course"] as const) {
      const res = buildSlashCommandDirectivesBlock({
        userRequest: "/grill-me Design a study planner",
        locale: "en",
        surface,
        activeSkillSlugs: ["grill-me"],
      });
      expect(res.hasGrillMe).toBe(true);
      expect(res.requiresTools).toBe(true);
      expect(res.runtimePatch.workspaceTools).toBe(true);
      expect(res.runtimePatch.agenticTools).toBe(true);
      expect(res.block).toContain("[ACTIVE SKILL PROTOCOL: /grill-me]");
      expect(res.block).toContain("ask_user_question");
    }
  });

  it("keeps clean skill pill message in Standalone expandSlashCommand while merging runtimePatch", () => {
    const skills = listChatSkills();
    const commands = resolveEffectiveSlashCommands([], [], skills);
    const expanded = expandSlashCommand(
      "/grill-me /codebase-reviewer Audit auth middleware",
      { workspaceTools: false, codeExecution: false },
      commands,
      "en"
    );
    expect(expanded.messageToSend).toBe(
      "/grill-me /codebase-reviewer Audit auth middleware"
    );
    expect(expanded.effectiveRuntime.workspaceTools).toBe(true);
    expect(expanded.effectiveRuntime.codeExecution).toBe(true);
  });

  it("exposes /grill-me in Course Chat slash commands", () => {
    expect(courseCommands().some((c) => c.command === "/grill-me")).toBe(true);
  });
});
