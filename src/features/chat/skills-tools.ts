import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { ChatSkillItem } from "./skills-presets";
import { listChatSkills, normalizeSkillSlug } from "./skills-service";

/**
 * Builds the Progressive Disclosure Skills block for the system prompt:
 * - Compact catalog (`slug`, `name`, `description`) for all enabled skills
 * - Full instructions injected immediately for any explicitly invoked/pinned skill
 */
export function buildSkillsSummaryPrompt(opts: {
  skills: ChatSkillItem[];
  activeSkillSlugs?: string[];
  allowTools?: boolean;
  locale: "vi" | "en";
}): string {
  const { skills, activeSkillSlugs = [], locale } = opts;
  if (skills.length === 0) return "";

  const activeSet = new Set(activeSkillSlugs.map((s) => s.trim().toLowerCase()));
  const catalogLines = skills.slice(0, 40).map(
    (s) => `- \`${s.slug}\` (${s.name}): ${s.description || s.category}`
  );

  const blocks: string[] = opts.allowTools === false ? [] : [
    locale === "vi"
      ? `[SKILLS — Bộ kỹ năng chuyên môn (${skills.length} skill đang bật)]\n${catalogLines.join("\n")}\n\nQUY TẮC SỬ DỤNG SKILLS (Progressive Disclosure):\n- Khi yêu cầu của người dùng khớp với mô tả của một Skill ở trên, hãy gọi \`load_skill({ slug })\` trước khi trả lời để nạp toàn bộ quy trình và template của Skill đó.\n- Nếu Skill có tệp tham chiếu (\`references\`), gọi \`read_skill_reference({ slug, path })\` khi cần.`
      : `[SKILLS — Available Specialist Skills (${skills.length} enabled)]\n${catalogLines.join("\n")}\n\nSKILL USAGE RULES (Progressive Disclosure):\n- When the user's request matches a Skill's description above, call \`load_skill({ slug })\` first to load its full workflow and templates.\n- If a loaded Skill lists bundled references, call \`read_skill_reference({ slug, path })\` as needed.`,
  ];

  // Immediately inject full instructions for explicitly invoked/pinned skills
  for (const skill of skills) {
    if (!activeSet.has(skill.slug.toLowerCase())) continue;
    const refList =
      opts.allowTools !== false && skill.references.length > 0
        ? `\nReferences available via read_skill_reference: ${skill.references.map((r) => r.path).join(", ")}`
        : "";
    blocks.push(
      `[ACTIVE SKILL: ${skill.name} (/${skill.slug})]\n${skill.instructionsMarkdown}${refList}`
    );
  }

  return blocks.join("\n\n");
}

export function buildSkillAgentTools(args: {
  projectId?: string | null;
  skills?: ChatSkillItem[];
  locale: "vi" | "en";
}): ToolSet {
  const { projectId, locale } = args;
  const isVi = locale === "vi";
  const enabledSkills = () => args.skills ?? listChatSkills({ projectId });
  const findSkill = (slug: string) => {
    const normalized = normalizeSkillSlug(slug);
    return enabledSkills().find((skill) => skill.enabled && skill.slug === normalized);
  };

  return {
    load_skill: tool({
      description: isVi
        ? "Nạp toàn bộ hướng dẫn quy trình (SKILL.md) và danh sách tệp tham chiếu của một Skill theo slug khi nhiệm vụ khớp với Skill đó."
        : "Load the full instructions (SKILL.md) and bundled reference list of an enabled Skill by slug when a task matches it.",
      inputSchema: z.object({
        slug: z.string().min(1).max(60),
      }),
      execute: async ({ slug }) => {
        const skill = findSkill(slug);
        if (!skill || !skill.enabled) {
          const available = enabledSkills().map((s) => s.slug);
          return {
            ok: false,
            error: isVi
              ? `Không tìm thấy Skill "${slug}". Các skill đang bật: ${available.join(", ")}`
              : `Skill "${slug}" not found or disabled. Enabled skills: ${available.join(", ")}`,
          };
        }
        return {
          ok: true,
          slug: skill.slug,
          name: skill.name,
          category: skill.category,
          toolPresets: skill.toolPresets,
          references: skill.references.map((r) => r.path),
          instructions: skill.instructionsMarkdown,
          summary: isVi
            ? `Đã nạp Skill: ${skill.name}`
            : `Loaded Skill: ${skill.name}`,
        };
      },
    }),

    read_skill_reference: tool({
      description: isVi
        ? "Đọc nội dung một tệp tham chiếu hoặc template đi kèm bên trong một Skill."
        : "Read a bundled reference or template file inside a Skill.",
      inputSchema: z.object({
        slug: z.string().min(1).max(60),
        path: z.string().min(1).max(200),
      }),
      execute: async ({ slug, path: refPath }) => {
        const skill = findSkill(slug);
        if (!skill) {
          return { ok: false, error: `Skill "${slug}" not found` };
        }
        const norm = refPath.trim().replace(/\\/g, "/").replace(/^\/+/, "");
        const ref =
          skill.references.find((r) => r.path === norm) ??
          skill.references.find((r) => r.path.toLowerCase() === norm.toLowerCase()) ??
          skill.references.find((r) => r.path.toLowerCase().endsWith(`/${norm.toLowerCase()}`));
        if (!ref) {
          return {
            ok: false,
            error: `Reference "${refPath}" not found in skill "${skill.slug}"`,
          };
        }
        return {
          ok: true,
          slug: skill.slug,
          path: ref.path,
          content: ref.content,
          summary: `${skill.slug} · ${ref.path}`,
        };
      },
    }),
  };
}
