"use client";

import { McpServersSection, ChatSettingsSkillsTab, ChatSettingsDataTab, bulkDeleteStandaloneSessionsApi, exportAllChats } from "@/features/standalone-chat";
import { useApp } from "@/components/providers/AppProvider";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { SaveStatusBadge } from "./SaveStatusBadge";
import { ChatAppearanceSettingsSection } from "./chat/ChatAppearanceSettingsSection";
import { ChatGeneralSettingsSection } from "./chat/ChatGeneralSettingsSection";
import { ChatRulesSettingsSection } from "./chat/ChatRulesSettingsSection";
import { ChatPluginsPanel } from "@/features/chat";
import { ExtensionStudio } from "@/features/chat-extensions";
import { ChatToolsSettingsSection } from "./chat/ChatToolsSettingsSection";
import { ChatWorkflowsSettingsSection } from "./chat/ChatWorkflowsSettingsSection";

function ChatSectionShell({
  title,
  subtitle,
  saveStatus,
  children,
}: {
  title: string;
  subtitle: string;
  saveStatus: "idle" | "saving" | "saved" | "error";
  children: React.ReactNode;
}) {
  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
            {subtitle}
          </p>
        </div>
        <SaveStatusBadge status={saveStatus} />
      </div>
      {children}
    </section>
  );
}

export function ChatSettingsPanels({ ws }: { ws: ReturnType<typeof useSettingsWorkspace> }) {
  const { locale } = useApp();
  const isVi = locale === "vi";
  return (
    <>
      {ws.activeTab === "chat-skills" && <ChatSettingsSkillsTab locale={locale} />}
      {ws.activeTab === "chat-data" && <ChatSettingsDataTab locale={locale}
        onBulkDelete={bulkDeleteStandaloneSessionsApi} onExportAll={async format => { await exportAllChats(format); }} />}
      {ws.activeTab === "chat-general" && (
        <ChatSectionShell
          title={isVi ? "Chat Studio · Chung & Giọng nói" : "Chat Studio · General & Voice"}
          subtitle={
            isVi
              ? "Đồng bộ 2 chiều với hộp thoại cài đặt trong /chat."
              : "Synced 2-way with the settings modal inside /chat."
          }
          saveStatus={ws.saveStatus.chatDefaults}
        >
          <ChatGeneralSettingsSection
            appSettings={ws.appSettings}
            locale={locale}
            onUpdate={(patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            }
          />
        </ChatSectionShell>
      )}

      {ws.activeTab === "chat-appearance" && (
        <ChatSectionShell
          title={isVi ? "Chat Studio · Giao diện Chat" : "Chat Studio · Appearance"}
          subtitle={
            isVi
              ? "Màu nhấn, kiểu bong bóng, phông chữ, độ rộng cột và chi tiết hiển thị."
              : "Accent color, message style, font, column width, and display details."
          }
          saveStatus={ws.saveStatus.chatDefaults}
        >
          <ChatAppearanceSettingsSection
            appSettings={ws.appSettings}
            locale={locale}
            onUpdate={(patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            }
          />
        </ChatSectionShell>
      )}

      {ws.activeTab === "chat-tools" && (
        <ChatSectionShell
          title={isVi ? "Chat Studio · Công cụ & Quyền" : "Chat Studio · Tools & Permissions"}
          subtitle={
            isVi
              ? "Bật/tắt công cụ mặc định và phân quyền chi tiết cho kho tri thức PageWise."
              : "Default tool capabilities and granular PageWise workspace permissions."
          }
          saveStatus={ws.saveStatus.chatDefaults}
        >
          <ChatToolsSettingsSection
            appSettings={ws.appSettings}
            locale={locale}
            onUpdate={(patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            }
          />
          <McpServersSection locale={locale} />
          <ExtensionStudio locale={locale}><ChatPluginsPanel locale={locale} /></ExtensionStudio>
        </ChatSectionShell>
      )}

      {ws.activeTab === "chat-rules" && (
        <ChatSectionShell
          title={isVi ? "Chat Studio · Quy tắc & Bộ nhớ AI" : "Chat Studio · Rules & Memory"}
          subtitle={
            isVi
              ? "Global System Prompt, Custom Rules bật/tắt và Bộ nhớ AI dài hạn."
              : "Global System Prompt, toggleable custom rules, and persistent AI memory."
          }
          saveStatus={ws.saveStatus.chatDefaults}
        >
          <ChatRulesSettingsSection
            appSettings={ws.appSettings}
            locale={locale}
            onUpdateSettings={(patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            }
          />
        </ChatSectionShell>
      )}

      {ws.activeTab === "chat-workflows" && (
        <ChatSectionShell
          title={isVi ? "Chat Studio · Lệnh nhanh (/)" : "Chat Studio · Slash Workflows (/)"}
          subtitle={
            isVi
              ? "Tạo lệnh / tùy chỉnh kèm mẫu {{input}} và ẩn/hiện các lệnh mặc định."
              : "Create custom / slash commands with {{input}} templates and toggle built-ins."
          }
          saveStatus={ws.saveStatus.chatDefaults}
        >
          <ChatWorkflowsSettingsSection
            appSettings={ws.appSettings}
            locale={locale}
            onUpdate={(patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            }
          />
        </ChatSectionShell>
      )}

    </>
  );
}
