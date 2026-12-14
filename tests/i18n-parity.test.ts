import { describe, it, expect } from "vitest";
import { translations } from "@/lib/i18n/translations";

describe("i18n namespace parity", () => {
  it("has identical translation keys between vi and en with non-empty values", () => {
    const viKeys = Object.keys(translations.vi).sort();
    const enKeys = Object.keys(translations.en).sort();

    expect(enKeys).toEqual(viKeys);
    expect(viKeys.length).toBeGreaterThan(150);

    for (const key of viKeys) {
      const k = key as keyof typeof translations.vi;
      expect(translations.vi[k].trim().length).toBeGreaterThan(0);
      expect(translations.en[k].trim().length).toBeGreaterThan(0);
    }
  });
});
