import { describe, expect, it } from "vitest";
import { LANDING_COPY } from "@/features/landing";

describe("landing copy integrity", () => {
  it("provides complete Vietnamese and English sections with valid internal links", () => {
    for (const locale of ["vi", "en"] as const) {
      const copy = LANDING_COPY[locale];
      expect(copy.hero.titleEmphasis.trim().length).toBeGreaterThan(0);
      expect(copy.hero.previewTabs).toHaveLength(4);
      expect(copy.workflow.steps).toHaveLength(4);
      expect(copy.architecture.pillars).toHaveLength(3);
      expect(copy.architecture.quickstart.tabs).toHaveLength(3);
      expect(copy.useCases.personas).toHaveLength(3);
      expect(copy.useCases.faqs.length).toBeGreaterThanOrEqual(4);

      for (const step of copy.workflow.steps) {
        expect(step.routeHref.startsWith("/")).toBe(true);
      }
      for (const link of copy.ctaFooter.quickLinks) {
        expect(link.href.startsWith("/")).toBe(true);
      }
    }
  });
});
