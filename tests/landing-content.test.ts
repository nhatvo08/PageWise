import { describe, expect, it } from "vitest";
import { LANDING_COPY } from "@/features/landing";

describe("landing copy integrity", () => {
  it("provides complete Vietnamese and English handbook sections with valid internal links", () => {
    for (const locale of ["vi", "en"] as const) {
      const copy = LANDING_COPY[locale];

      expect(copy.nav.chapters).toHaveLength(7);
      expect(copy.hero.titleEmphasis.trim().length).toBeGreaterThan(0);
      expect(copy.hero.previewTabs).toHaveLength(6);
      expect(copy.appMap.routes.length).toBeGreaterThanOrEqual(10);
      expect(copy.appMap.firstRunSteps).toHaveLength(5);
      expect(copy.pillars.items).toHaveLength(5);
      expect(copy.handbook.chapters).toHaveLength(6);
      expect(copy.commands.items.length).toBeGreaterThanOrEqual(15);
      expect(copy.quickstart.stats).toHaveLength(6);
      expect(copy.quickstart.tabs).toHaveLength(4);
      expect(copy.quickstart.providers).toHaveLength(5);
      expect(copy.useCases.personas).toHaveLength(4);
      expect(copy.useCases.faqs.length).toBeGreaterThanOrEqual(6);

      for (const routeItem of copy.appMap.routes) {
        expect(routeItem.route.startsWith("/")).toBe(true);
      }
      for (const pillar of copy.pillars.items) {
        expect(pillar.routeHref.startsWith("/")).toBe(true);
      }
      for (const chapter of copy.handbook.chapters) {
        expect(chapter.routeHref.startsWith("/")).toBe(true);
      }
      for (const persona of copy.useCases.personas) {
        expect(persona.ctaHref.startsWith("/")).toBe(true);
      }
      for (const link of copy.ctaFooter.quickLinks) {
        expect(link.href.startsWith("/")).toBe(true);
      }
    }
  });
});
