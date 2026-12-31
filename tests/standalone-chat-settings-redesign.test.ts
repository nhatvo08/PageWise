import { describe, expect, it } from "vitest";
import * as SidebarParts from "@/features/standalone-chat/components/StandaloneSidebarParts";
import {
  CHAT_SETTINGS_GROUPS,
  isValidChatSettingsTabId,
  TABS,
} from "@/features/standalone-chat/components/settings/ChatSettingsTabs";
import {
  buildExternalSettingsHref,
  EXTERNAL_SETTINGS_DIRECTORY,
} from "@/features/standalone-chat/components/settings/ExternalSettingsLinkBar";

describe("Standalone chat sidebar cleanup & deep settings architecture", () => {
  it("removes SidebarFooterSection (bottom AI Assistant & Settings buttons) from sidebar parts", () => {
    expect("SidebarFooterSection" in SidebarParts).toBe(false);
  });

  it("organizes Chat Settings tabs across 5 groups with all deep control tabs", () => {
    expect(CHAT_SETTINGS_GROUPS.map((g) => g.id)).toEqual([
      "session",
      "ai_engine",
      "agent_tools",
      "personas_rules",
      "studio_system",
    ]);

    const ids = new Set(TABS.map((t) => t.id));
    for (const required of [
      "session",
      "models",
      "engine",
      "tools",
      "harness",
      "traces",
      "assistants",
      "rules",
      "skills",
      "workflows",
      "plugins",
      "schedules",
      "general",
      "appearance",
      "usage",
      "data",
      "external",
    ]) {
      expect(ids.has(required as never)).toBe(true);
      expect(isValidChatSettingsTabId(required)).toBe(true);
    }

    expect(isValidChatSettingsTabId("nonexistent")).toBe(false);
    expect(isValidChatSettingsTabId(null)).toBe(false);

    // E2E compatibility check: Extension Studio label must stay intact
    const pluginsTab = TABS.find((t) => t.id === "plugins");
    expect(pluginsTab?.labelVi).toBe("Extension Studio");
    expect(pluginsTab?.labelEn).toBe("Extension Studio");

    // Every group must have at least one tab and bilingual copy
    for (const group of CHAT_SETTINGS_GROUPS) {
      expect(TABS.some((t) => t.group === group.id)).toBe(true);
      expect(group.labelVi.trim().length).toBeGreaterThan(0);
      expect(group.labelEn.trim().length).toBeGreaterThan(0);
    }
    for (const tab of TABS) {
      expect(tab.labelVi.trim().length).toBeGreaterThan(0);
      expect(tab.labelEn.trim().length).toBeGreaterThan(0);
      expect(tab.descVi.trim().length).toBeGreaterThan(0);
      expect(tab.descEn.trim().length).toBeGreaterThan(0);
      expect(tab.externalTab.trim().length).toBeGreaterThan(0);
    }
  });

  it("builds round-trip external /settings URLs with from=chat, session, and chatTab params", () => {
    expect(
      buildExternalSettingsHref("ai-routing", {
        sessionId: "sess-123",
        chatTab: "engine",
      })
    ).toBe("/settings?tab=ai-routing&from=chat&session=sess-123&chatTab=engine");

    expect(
      buildExternalSettingsHref("overview", {
        sessionId: null,
        chatTab: "external",
      })
    ).toBe("/settings?from=chat&chatTab=external");

    expect(buildExternalSettingsHref("diagnostics")).toBe(
      "/settings?tab=diagnostics&from=chat"
    );
  });

  it("provides a complete bilingual External Settings directory without duplicate tabs", () => {
    const seenTabs = new Set<string>();
    const seenGroups = new Set<string>();
    for (const item of EXTERNAL_SETTINGS_DIRECTORY) {
      expect(seenTabs.has(item.tab)).toBe(false);
      seenTabs.add(item.tab);
      seenGroups.add(item.group);
      expect(item.labelVi.trim().length).toBeGreaterThan(0);
      expect(item.labelEn.trim().length).toBeGreaterThan(0);
      expect(item.descVi.trim().length).toBeGreaterThan(0);
      expect(item.descEn.trim().length).toBeGreaterThan(0);
    }
    expect(seenGroups.has("ai")).toBe(true);
    expect(seenGroups.has("learning")).toBe(true);
    expect(seenGroups.has("system")).toBe(true);
  });
});
