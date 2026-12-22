import { SETTINGS_CATEGORIES, settingsSectionRegistry, type SettingsSectionDescriptor } from "@/core";
import "./registry";

const aliases = new Map([
  ["ai-providers", "ai"], ["appearance-general", "appearance"],
  ["learner-profile", "profile"], ["fsrs-study", "study"],
]);

export const tabFor = (section: string) => aliases.get(section) ?? section;
export type Section = SettingsSectionDescriptor & { tab: string };

export function getSettingsGroups(admin: boolean) {
  const sections = settingsSectionRegistry.list()
    .filter(s => admin || s.id !== "admin-users")
    .map(s => ({ ...s, tab: tabFor(s.id) }))
    .sort((a, b) => a.order - b.order);
  return SETTINGS_CATEGORIES.map(group => ({
    ...group, items: sections.filter(s => s.category === group.id),
  })).filter(g => g.items.length);
}
export type Group = ReturnType<typeof getSettingsGroups>[number];
