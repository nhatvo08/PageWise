import { SETTINGS_CATEGORIES, settingsSectionRegistry, type SettingsSectionDescriptor } from "@/core";
import "./registry";

const aliases = new Map([
  ["prompt-templates", "ai-routing"],
  ["ai-providers", "ai"], ["appearance-general", "appearance"],
  ["learner-profile", "profile"], ["fsrs-study", "study"],
  ["rag", "rag-ingestion"],
]);

export const tabFor = (section: string) => aliases.get(section) ?? section;
export type Section = SettingsSectionDescriptor & { tab: string };

export function getSettingsGroups() {
  const sections = settingsSectionRegistry.list()
    .map(s => ({ ...s, tab: tabFor(s.id) }))
    .sort((a, b) => a.order - b.order);
  return SETTINGS_CATEGORIES.map(group => ({
    ...group, items: sections.filter(s => s.category === group.id),
  })).filter(g => g.items.length);
}
export type Group = ReturnType<typeof getSettingsGroups>[number];
