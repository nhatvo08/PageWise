import { describe, expect, it } from "vitest";
import { evaluatePatternPermission, extractToolArgSubject } from "@/core";
import { DIRECT_MUTATION_REVIEW_TOOLS } from "@/features/chat/server";
import { buildPreviewBridgeScript } from "@/features/sandbox";
import { buildConsoleBridgeScript } from "@/features/artifacts";
import {
  computeLexicalRelevance, decodeDuckDuckGoHref, matchesDomainRule, normalizeDomainEntry,
} from "@/lib/ai/web-search";

describe("Workspace boundaries", () => {
  it("keeps IDs inside the preview script literal and distinguishes the two message formats", () => {
    const id = 'item</script><script>unexpected()</script>';
    const preview = buildPreviewBridgeScript(id);
    const artifact = buildConsoleBridgeScript(id);
    for (const html of [preview, artifact]) {
      expect(html.match(/<script>/g)).toHaveLength(1);
      expect(html.match(/<\/script>/g)).toHaveLength(1);
      expect(html).toContain("\\u003c/script>");
    }
    expect(preview).toContain("__pwSandboxPreviewEvent:true,sessionId:");
    expect(artifact).toContain("__pwArtifactEvent:true,__pwArtifactError:");
  });

  it("keeps direct workspace changes subject to an explicit deny", () => {
    expect(DIRECT_MUTATION_REVIEW_TOOLS.has("update_course")).toBe(true);
    const toolArgs = { courseId: "course-1" };
    expect(extractToolArgSubject("update_course", toolArgs)).toBe("course-1");
    for (const toolName of DIRECT_MUTATION_REVIEW_TOOLS) {
      const permission = evaluatePatternPermission({
        toolName, toolArgs, riskLevel: "review", policy: { deniedTools: [toolName] },
      });
      expect(permission.decision).toBe("deny");
    }
  });

  it("normalizes search rules at host boundaries and drops non-web redirects", () => {
    const rule = normalizeDomainEntry("https://www.Example.org:443/path");
    expect(rule).toBe("example.org");
    expect(matchesDomainRule("docs.example.org", rule)).toBe(true);
    expect(matchesDomainRule("notexample.org", rule)).toBe(false);
    expect(decodeDuckDuckGoHref("/l/?uddg=javascript%3Aalert(1)")).toBeNull();
    expect(decodeDuckDuckGoHref("/l/?uddg=https%3A%2F%2Fexample.org%2F")).toBe("https://example.org/");
    const relevance = (title: string) => computeLexicalRelevance(["học tập"], title, "", "https://example.org");
    expect(relevance("Hoc tap")).toBeGreaterThan(relevance("other"));
  });
});
