"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FolderSync,
  HardDrive,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  emitAiSettingsUpdated,
  updateAppSettingsApi,
  usePreferences,
  type KnowledgeWorkspaceSettings,
} from "@/features/settings";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { VaultSettingsGeneralTab } from "./VaultSettingsGeneralTab";
import { VaultTrashTab } from "./VaultTrashTab";
import { VaultLocalSyncTab } from "./VaultLocalSyncTab";
import { VaultAttachmentsTemplatesTab } from "./VaultAttachmentsTemplatesTab";

export type VaultSettingsTabId = "general" | "trash" | "sync" | "storage";

interface VaultSettingsModalProps {
  open: boolean;
  initialTab?: VaultSettingsTabId;
  trashCount?: number;
  conflictCount?: number;
  onClose: () => void;
  onVaultMutated: () => void;
}

export function VaultSettingsModal({
  open,
  initialTab = "general",
  trashCount = 0,
  conflictCount = 0,
  onClose,
  onVaultMutated,
}: VaultSettingsModalProps) {
  const { locale } = useApp();
  const isVi = locale === "vi";
  const prefSettings = usePreferences().knowledgeWorkspaceSettings;
  const [activeTab, setActiveTab] = useState<VaultSettingsTabId>(initialTab);
  const [localSettings, setLocalSettings] =
    useState<KnowledgeWorkspaceSettings>(prefSettings);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setLocalSettings(prefSettings);
      setSavingMsg(null);
    }
  }, [open, initialTab, prefSettings]);

  useEscapeKey(open, onClose);

  const handlePatchSettings = useCallback(
    (partial: Partial<KnowledgeWorkspaceSettings>) => {
      setLocalSettings((prev) => {
        const next = { ...prev, ...partial };
        setSavingMsg(isVi ? "Đang lưu..." : "Saving...");
        void updateAppSettingsApi({
          knowledgeWorkspaceSettings: next,
        })
          .then(() => {
            emitAiSettingsUpdated();
            setSavingMsg(isVi ? "Đã lưu" : "Saved");
            setTimeout(() => setSavingMsg(null), 1500);
          })
          .catch(() => {
            setSavingMsg(isVi ? "Lỗi khi lưu" : "Save failed");
          });
        return next;
      });
    },
    [isVi]
  );

  if (!open) return null;

  const tabs: Array<{
    id: VaultSettingsTabId;
    icon: typeof Settings2;
    label: string;
    badge?: number;
    badgeDanger?: boolean;
  }> = [
    {
      id: "general",
      icon: SlidersHorizontal,
      label: isVi ? "Chung & Trình soạn thảo" : "General & Editor",
    },
    {
      id: "trash",
      icon: Trash2,
      label: isVi ? "Thùng rác" : "Trash",
      badge: trashCount > 0 ? trashCount : undefined,
    },
    {
      id: "sync",
      icon: FolderSync,
      label: isVi ? "Đồng bộ thư mục Local" : "Local Folder Sync",
      badge: conflictCount > 0 ? conflictCount : undefined,
      badgeDanger: conflictCount > 0,
    },
    {
      id: "storage",
      icon: HardDrive,
      label: isVi ? "Tệp đính kèm & Bản mẫu" : "Attachments & Templates",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.48)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-4xl h-[82vh] max-h-[760px] flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2">
            <Settings2 className="h-4.5 w-4.5" style={{ color: "var(--accent)" }} />
            <h3 className="text-sm font-bold">
              {isVi ? "Cài đặt Ghi chú (Notes Vault)" : "Notes Vault Settings"}
            </h3>
            {savingMsg && (
              <span
                className="ml-2 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {savingMsg}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            aria-label={isVi ? "Đóng" : "Close"}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Sidebar + Content */}
        <div className="flex flex-1 min-h-0 flex-col sm:flex-row">
          <nav
            className="flex sm:w-56 shrink-0 flex-row sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto border-b sm:border-b-0 sm:border-r p-2.5"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium shrink-0 sm:w-full text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1 truncate">{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: tab.badgeDanger
                          ? "var(--danger-soft)"
                          : "var(--bg-elevated)",
                        color: tab.badgeDanger ? "var(--danger)" : "var(--text-primary)",
                      }}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-h-0 overflow-y-auto p-5">
            {activeTab === "general" && (
              <VaultSettingsGeneralTab
                locale={locale}
                settings={localSettings}
                onPatchSettings={handlePatchSettings}
              />
            )}
            {activeTab === "trash" && (
              <VaultTrashTab
                locale={locale}
                retentionDays={localSettings.vaultTrashRetentionDays}
                onChangeRetentionDays={(days) =>
                  handlePatchSettings({ vaultTrashRetentionDays: days })
                }
                onVaultMutated={onVaultMutated}
              />
            )}
            {activeTab === "sync" && (
              <VaultLocalSyncTab
                locale={locale}
                settings={localSettings}
                onPatchSettings={handlePatchSettings}
                onVaultMutated={onVaultMutated}
              />
            )}
            {activeTab === "storage" && (
              <VaultAttachmentsTemplatesTab
                locale={locale}
                onVaultMutated={onVaultMutated}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
