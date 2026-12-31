import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import {
  BUILTIN_SKILL_PRESETS,
  buildSkillAgentTools,
  buildSkillsSummaryPrompt,
  createChatSkill,
  deleteChatSkill,
  duplicateChatSkill,
  exportSkillToZip,
  importSkillFromZip,
  listChatSkills,
  parseSkillMarkdown,
  resetBuiltInSkill,
  serializeSkillMarkdown,
  updateChatSkill,
} from "@/features/chat/server";
import { resolveEffectiveSlashCommands } from "@/features/standalone-chat";

describe("Phase 3: Customizable Skills (Progressive Disclosure) & Upgraded Slash Commands", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase3-skills-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("seeds 13 built-in skills, allows editing & resetting built-ins, and round-trips SKILL.md & ZIP", async () => {
    const initial = listChatSkills({ includeDisabled: true });
    expect(initial).toHaveLength(BUILTIN_SKILL_PRESETS.length);
    expect(initial).toHaveLength(13);

    const reviewer = initial.find((s) => s.slug === "codebase-reviewer")!;
    expect(reviewer.isBuiltIn).toBe(true);
    expect(reviewer.isCustomized).toBe(false);

    // Customize built-in skill directly
    const edited = updateChatSkill(reviewer.id, {
      name: "My Custom Reviewer",
      instructionsMarkdown: "# Custom Instructions\nCheck TypeScript strictness.",
    });
    expect(edited?.name).toBe("My Custom Reviewer");
    expect(edited?.isCustomized).toBe(true);

    // Reset built-in skill back to default
    const restored = resetBuiltInSkill(reviewer.id);
    expect(restored?.name).toBe(reviewer.name);
    expect(restored?.isCustomized).toBe(false);

    // Duplicate & delete custom skill
    const copy = duplicateChatSkill(reviewer.id);
    expect(copy?.isBuiltIn).toBe(false);
    expect(copy?.slug).toContain("codebase-reviewer-copy");
    expect(deleteChatSkill(copy!.id)).toBe(true);

    // Round-trip SKILL.md & ZIP with references
    const created = createChatSkill({
      name: "SQL Optimizer",
      slug: "sql-optimizer",
      description: "Optimize slow SQL queries and indexes.",
      instructionsMarkdown: "# SQL Optimizer\nAlways inspect EXPLAIN ANALYZE.",
      references: [{ path: "references/index-rules.md", content: "Prefer composite B-tree." }],
    });
    const md = serializeSkillMarkdown(created);
    const parsedMd = parseSkillMarkdown(md);
    expect(parsedMd.slug).toBe("sql-optimizer");
    expect(parsedMd.instructionsMarkdown).toContain("EXPLAIN ANALYZE");

    const zipBuf = await exportSkillToZip(created);
    const imported = await importSkillFromZip(zipBuf, "Imported SQL");
    expect(imported.name).toBe("SQL Optimizer");
    expect(imported.references).toHaveLength(1);
    expect(imported.references[0].content).toContain("composite B-tree");
  });

  it("exposes Progressive Disclosure prompt and load_skill / read_skill_reference tools", async () => {
    const skills = listChatSkills();
    const prompt = buildSkillsSummaryPrompt({
      skills,
      activeSkillSlugs: ["codebase-reviewer"],
      locale: "vi",
    });
    expect(prompt).toContain("data-spreadsheet-analyst");
    expect(prompt).toContain("[ACTIVE SKILL:");

    const tools = buildSkillAgentTools({ locale: "en" });
    const loaded = (await tools.load_skill.execute!(
      { slug: "codebase-reviewer" },
      { toolCallId: "sk1", messages: [], context: {} }
    )) as { ok: boolean; instructions: string; references: string[] };
    expect(loaded.ok).toBe(true);
    expect(loaded.instructions).toContain("Codebase Reviewer");
    expect(loaded.references).toContain("references/security-checklist.md");

    const ref = (await tools.read_skill_reference.execute!(
      { slug: "codebase-reviewer", path: "references/security-checklist.md" },
      { toolCallId: "sk2", messages: [], context: {} }
    )) as { ok: boolean; content: string };
    expect(ref.ok).toBe(true);
    expect(ref.content).toContain("Path traversal");
  });

  it("supports Claude slash command suite, built-in command overrides, and skill slash triggers", () => {
    const skills = listChatSkills();
    const resolved = resolveEffectiveSlashCommands(
      [
        {
          id: "override-plan",
          overridesBuiltInId: "plan",
          command: "/plan",
          label: "My Custom Planner",
          description: "Custom planning workflow",
          promptTemplate: "Build an agile sprint plan for: {{input}}",
          skillSlug: "codebase-reviewer",
          runtimePatch: { workspaceTools: true },
        },
      ],
      ["new"],
      skills
    );

    // Built-in /plan was overridden
    const planCmd = resolved.find((c) => c.command === "/plan");
    expect(planCmd?.labelEn).toBe("My Custom Planner");
    expect(planCmd?.isCustomized).toBe(true);
    expect(planCmd?.buildPrompt("Auth refactor", "en")).toContain(
      "[Skill: /codebase-reviewer] Build an agile sprint plan for: Auth refactor"
    );

    // /new was disabled
    expect(resolved.some((c) => c.command === "/new")).toBe(false);

    // Claude suite & Phase 1 commands exist
    expect(resolved.some((c) => c.command === "/grill-me")).toBe(true);
    expect(resolved.some((c) => c.command === "/verify")).toBe(true);
    expect(resolved.some((c) => c.command === "/review-mistakes")).toBe(true);
    expect(resolved.some((c) => c.command === "/tldr")).toBe(true);
    expect(resolved.some((c) => c.command === "/research")).toBe(true);
    expect(resolved.some((c) => c.command === "/analyze")).toBe(true);
    expect(resolved.some((c) => c.command === "/export")).toBe(true);
    expect(resolved.some((c) => c.command === "/compact")).toBe(true);
    expect(resolved.some((c) => c.command === "/memory")).toBe(true);

    // Enabled skills are projected as /<slug>
    const skillCmd = resolved.find((c) => c.command === "/data-spreadsheet-analyst");
    expect(skillCmd?.isSkill).toBe(true);
  });
});
