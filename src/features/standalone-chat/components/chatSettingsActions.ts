import type { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import type { useStandaloneChat } from "../hooks/useStandaloneChat";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { translations } from "@/lib/i18n/translations";

export function chatSettingsActions({
  chat, providerDrawer, locale, setEditingAssistant, setAssistantModalOpen,
  setEditingProject, setProjectModalOpen,
}: {
  chat: ReturnType<typeof useStandaloneChat>;
  providerDrawer: ReturnType<typeof useInlineProviderDrawer>;
  locale: "vi" | "en";
  setEditingAssistant: (assistant: ChatAssistantItem | null) => void;
  setAssistantModalOpen: (open: boolean) => void;
  setEditingProject: (project: ChatProjectItem | null) => void;
  setProjectModalOpen: (open: boolean) => void;
}) {
  function editAssistant(assistant: ChatAssistantItem | null) {
    setEditingAssistant(assistant);
    setAssistantModalOpen(true);
  }
  function editProject(project: ChatProjectItem | null) {
    setEditingProject(project);
    setProjectModalOpen(true);
  }
  return {
    onUpdateSettings: chat.updateChatSettings,
    onAddProvider: providerDrawer.openCreate,
    onEditProvider: providerDrawer.openEdit,
    onCloneProvider: chat.handleCloneProvider,
    onDeleteProvider: chat.handleDeleteProvider,
    onSetDefaultProvider: chat.handleSetDefaultProvider,
    onCreateAssistant: () => editAssistant(null),
    onEditAssistant: editAssistant,
    onDuplicateAssistant: async (assistant: ChatAssistantItem) => {
      const { name, description, icon, systemPrompt, defaultProviderId, defaultRuntime, starterPrompts } = assistant;
      await chat.handleSaveAssistant({
        name: `${name} (${translations[locale].assistantCopySuffix})`,
        description, icon, systemPrompt, defaultProviderId, defaultRuntime, starterPrompts,
      });
    },
    onDeleteAssistant: chat.handleDeleteAssistant,
    onCreateProject: () => editProject(null),
    onEditProject: editProject,
    onDeleteProject: chat.handleDeleteProject,
  };
}
