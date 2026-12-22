import { describe, expect, it } from "vitest";
import {
  buildArtifactRefinePrompt,
  type VersionedStudioArtifact,
} from "@/features/artifacts";

describe("Artifact Studio Phase 3 — Inline AI Refine Prompt Builder", () => {
  const sample: VersionedStudioArtifact = {
    id: "m1:art-0",
    artifactKey: "sales-dash",
    title: "Sales Dashboard",
    kind: "react",
    codeLang: "tsx",
    code: "export default function App(){ return <div>v1</div>; }",
    source: "user",
    version: 2,
    totalVersions: 2,
  };

  it("includes user-edited latestCode, title, and stable id in Vietnamese and English", () => {
    const edited = "export default function App(){ return <div>edited by user</div>; }";

    const viPrompt = buildArtifactRefinePrompt({
      artifact: sample,
      instruction: "Thêm biểu đồ cột",
      latestCode: edited,
      locale: "vi",
    });
    expect(viPrompt).toContain('id="sales-dash"');
    expect(viPrompt).toContain('title="Sales Dashboard"');
    expect(viPrompt).toContain("Thêm biểu đồ cột");
    expect(viPrompt).toContain("edited by user");

    const enPrompt = buildArtifactRefinePrompt({
      artifact: sample,
      instruction: "Add bar chart",
      latestCode: edited,
      locale: "en",
    });
    expect(enPrompt).toContain('id="sales-dash"');
    expect(enPrompt).toContain("Add bar chart");
    expect(enPrompt).toContain("edited by user");
  });

  it("truncates oversized artifact payloads safely", () => {
    const huge = "x".repeat(20_000);
    const prompt = buildArtifactRefinePrompt({
      artifact: sample,
      instruction: "Optimize",
      latestCode: huge,
      locale: "en",
    });
    expect(prompt).toContain("... (truncated)");
    expect(prompt.length).toBeLessThan(16_000);
  });
});
