import { describe, expect, it } from "vitest";
import {
  ALL_NAV_ITEMS,
  MORE_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
  QUICK_CREATE_ACTIONS,
  isFullBleedWorkspacePath,
  isNavItemActive,
  normalizeSearchText,
} from "@/components/layout/nav-config";

describe("nav-config", () => {
  it("keeps primary, more, and utility nav items unique", () => {
    const ids = ALL_NAV_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PRIMARY_NAV_ITEMS.map((i) => i.href)).toEqual([
      "/library",
      "/courses",
      "/notes",
      "/flashcards",
      "/chat",
      "/sandbox",
    ]);
    expect(MORE_NAV_ITEMS).toEqual([]);
    expect(QUICK_CREATE_ACTIONS.length).toBeGreaterThanOrEqual(4);
    expect(QUICK_CREATE_ACTIONS.every((a) => a.href.includes("?"))).toBe(true);
  });

  it("matches active routes accurately", () => {
    expect(isNavItemActive("/", { href: "/", exact: true })).toBe(true);
    expect(isNavItemActive("/library", { href: "/", exact: true })).toBe(false);
    expect(isNavItemActive("/courses", { href: "/courses" })).toBe(true);
    expect(isNavItemActive("/courses/abc-123", { href: "/courses" })).toBe(true);
    expect(isNavItemActive("/courses-extra", { href: "/courses" })).toBe(false);
    expect(isNavItemActive("/flashcards/review", { href: "/flashcards" })).toBe(true);
  });

  it("identifies full-bleed workspace paths vs centered content pages", () => {
    expect(isFullBleedWorkspacePath("/chat")).toBe(true);
    expect(isFullBleedWorkspacePath("/notes")).toBe(true);
    expect(isFullBleedWorkspacePath("/sandbox")).toBe(true);
    expect(isFullBleedWorkspacePath("/courses/course-1")).toBe(true);
    expect(isFullBleedWorkspacePath("/courses")).toBe(false);
    expect(isFullBleedWorkspacePath("/")).toBe(false);
    expect(isFullBleedWorkspacePath("/library")).toBe(false);
    expect(isFullBleedWorkspacePath("/flashcards")).toBe(false);
    expect(isFullBleedWorkspacePath("/settings")).toBe(false);
  });

  it("normalizes Vietnamese diacritics for Command Palette search", () => {
    expect(normalizeSearchText("Thẻ nhớ")).toBe("the nho");
    expect(normalizeSearchText("Môn học & Đề thi")).toBe("mon hoc & de thi");
    expect(normalizeSearchText("  Tổng quan  ")).toBe("tong quan");
  });
});
