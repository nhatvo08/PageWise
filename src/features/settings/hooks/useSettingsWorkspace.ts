"use client";

import { useCallback, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { fetchProvidersApi } from "../api";
import { emitAiSettingsUpdated, type ProviderRow } from "../types";
import { useAppSettingsEditor } from "./useAppSettingsEditor";
import {
  useProviderCrudActions,
  useProviderDiagnosticActions,
  useProviderDrawerState,
} from "./useSettingsWorkspaceHelpers";

export function useSettingsWorkspace(activeTab: string = "overview") {
  const { t, locale } = useApp();

  const setActiveTab = useCallback((next: string) => {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.pushState(null, "", url.toString());
    }
  }, []);

  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const editor = useAppSettingsEditor(setProviders);
  const { setErrorBanner } = editor;

  const refreshProviders = useCallback(async () => {
    setProviders(await fetchProvidersApi());
    emitAiSettingsUpdated({});
  }, []);

  const drawer = useProviderDrawerState(providers.length, setErrorBanner);
  const crud = useProviderCrudActions({
    providers,
    form: drawer.form,
    originalEndpoint: drawer.originalEndpoint,
    locale,
    t,
    setErrorBanner,
    setTestResult: drawer.setTestResult,
    closeDrawer: drawer.closeDrawer,
    openEditDrawer: drawer.openEditDrawer,
    refreshProviders,
  });
  const diagnostics = useProviderDiagnosticActions({
    form: drawer.form,
    setForm: drawer.setForm,
    setTestResult: drawer.setTestResult,
    setDiscoveredModels: drawer.setDiscoveredModels,
    setDiscoverError: drawer.setDiscoverError,
    t,
  });

  return {
    activeTab,
    setActiveTab,
    providers,
    ...editor,
    drawerOpen: drawer.drawerOpen,
    form: drawer.form,
    setForm: drawer.setForm,
    savingProvider: crud.savingProvider,
    cloningId: crud.cloningId,
    testingKey: diagnostics.testingKey,
    testResult: drawer.testResult,
    discoveringModels: diagnostics.discoveringModels,
    discoveredModels: drawer.discoveredModels,
    discoverError: drawer.discoverError,
    openCreateDrawer: drawer.openCreateDrawer,
    openEditDrawer: drawer.openEditDrawer,
    closeDrawer: drawer.closeDrawer,
    applyPreset: drawer.applyPreset,
    handleSaveProvider: crud.handleSaveProvider,
    handleDeleteProvider: crud.handleDeleteProvider,
    pendingDeleteProviderId: crud.pendingDeleteProviderId,
    deletingProvider: crud.deletingProvider,
    cancelDeleteProvider: crud.cancelDeleteProvider,
    confirmDeleteProvider: crud.confirmDeleteProvider,
    handleCloneProvider: crud.handleCloneProvider,
    handleAssignRole: crud.handleAssignRole,
    handleTestProvider: diagnostics.handleTestProvider,
    handleDiscoverModels: diagnostics.handleDiscoverModels,
  };
}
