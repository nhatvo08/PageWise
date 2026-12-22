"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  Palette,
  Puzzle,
  Search,
  Settings2,
  Shield,
  Slash,
  Sliders,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import type {
  AppSettingsValues,
  ProviderRow,
  SaveIndicatorState,
} from "@/features/settings";
import { ChatPluginsPanel } from "@/features/chat";
import { translations } from "@/lib/i18n/translations";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import { ChatSettingsAppearanceTab } from "./ChatSettingsAppearanceTab";
import { ChatSettingsDataTab } from "./ChatSettingsDataTab";
import { ChatSettingsGeneralTab } from "./ChatSettingsGeneralTab";
import { ChatSettingsModelsTab } from "./ChatSettingsModelsTab";
import { ChatSettingsRulesTab } from "./ChatSettingsRulesTab";
import { ChatSettingsSkillsTab } from "./ChatSettingsSkillsTab";
import { ChatSettingsToolsTab } from "./ChatSettingsToolsTab";
import { ChatSettingsWorkflowsTab } from "./ChatSettingsWorkflowsTab";

export type ChatSettingsTabId =
  | "general"
  | "appearance"
  | "models"
  | "tools"
  | "rules"
  | "skills"
  | "plugins"
  | "workflows"
  | "data";

interface ChatSettingsModalProps {
  open: boolean;
  suspendEscape?: boolean;
  initialTab?: ChatSettingsTabId;
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  providers: ProviderRow[];
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  onClose: () => void;
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onAddProvider: () => void;
  onEditProvider: (provider: ProviderRow) => void;
  onCloneProvider: (id: string) => Promise<void>;
  onDeleteProvider: (id: string) => Promise<void>;
  onSetDefaultProvider: (id: string) => Promise<void>;
  onCreateAssistant: () => void;
  onEditAssistant: (assistant: ChatAssistantItem) => void;
  onDuplicateAssistant: (assistant: ChatAssistantItem) => Promise<void>;
  onDeleteAssistant: (id: string) => Promise<void>;
  onCreateProject: () => void;
  onEditProject: (project: ChatProjectItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
  onExportAllChats: (format: "json" | "md") => Promise<void>;
  onBulkDeleteSessions: (
    scope: "unpinned" | "all"
  ) => Promise<{ deletedCount: number }>;
  onSkillsChanged?: () => void;
}

interface TabDef {
  id: ChatSettingsTabId;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  keywords: string;
  icon: React.ReactNode;
}

const TABS: TabDef[] = [
  {
    id: "general",
    labelVi: "Chung & Giọng nói",
    labelEn: "General & Voice",
    descVi: "Hành vi hội thoại, phím gửi, tốc độ đọc TTS và phím tắt nhanh.",
    descEn: "Conversation behavior, send key, TTS speed, and keyboard shortcuts.",
    keywords: "general voice tts speed auto title learner profile artifacts enter shortcut chung giong noi phim tat",
    icon: <Sliders className="h-4 w-4" />,
  },
  {
    id: "appearance",
    labelVi: "Giao diện",
    labelEn: "Appearance",
    descVi: "Tinh chỉnh màu nhấn, kiểu bong bóng, phông chữ, cỡ chữ, độ rộng và chi tiết hiển thị đoạn chat.",
    descEn: "Customize chat accent, message style, typography, column width, and display details.",
    keywords: "appearance visual ui theme color accent bubble flat card font size line height width density avatar giao dien mau chu bong bong",
    icon: <Palette className="h-4 w-4" />,
  },
  {
    id: "models",
    labelVi: "Models & Providers",
    labelEn: "Models & Providers",
    descVi: "Chọn model chính, model so sánh, mức suy luận và quản lý toàn bộ AI Providers.",
    descEn: "Configure primary/compare models, default reasoning effort, and manage AI Providers.",
    keywords: "model provider api key openai gemini claude ollama compare reasoning thinking suy luan",
    icon: <Cpu className="h-4 w-4" />,
  },
  {
    id: "tools",
    labelVi: "Công cụ & Quyền",
    labelEn: "Tools & Permissions",
    descVi: "Bật/tắt công cụ mặc định và phân quyền chi tiết cho kho tri thức PageWise.",
    descEn: "Configure default tool capabilities and granular PageWise workspace permissions.",
    keywords: "tools web search url code sandbox workspace permissions library notes courses cong cu quyen",
    icon: <Wrench className="h-4 w-4" />,
  },
  {
    id: "rules",
    labelVi: "Quy tắc, Trợ lý & Dự án",
    labelEn: "Rules, Assistants & Projects",
    descVi: "Global System Prompt, Quy tắc bật/tắt kiểu Antigravity, quản lý Trợ lý AI và Dự án.",
    descEn: "Global System Prompt, toggleable Custom Rules, AI Assistants, and Projects.",
    keywords: "rules system prompt custom instructions assistants personas projects quy tac tro ly du an",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    id: "plugins",
    labelVi: translations.vi.pluginTitle,
    labelEn: translations.en.pluginTitle,
    descVi: translations.vi.pluginSub,
    descEn: translations.en.pluginSub,
    keywords: "plugins extensions mcp json commands skills tools tien ich mo rong",
    icon: <Puzzle className="h-4 w-4" />,
  },
  {
    id: "skills",
    labelVi: "Kỹ năng AI (Skills)",
    labelEn: "AI Skills",
    descVi: "Tạo, chỉnh sửa toàn bộ Skills (kể cả Built-in), gắn tài liệu tham chiếu & Import/Export SKILL.md / ZIP.",
    descEn: "Create, customize all Skills (including built-in), manage references, and Import/Export SKILL.md / ZIP.",
    keywords: "skills skill.md progressive disclosure template ky nang chuyen mon import export",
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    id: "workflows",
    labelVi: "Lệnh nhanh (/)",
    labelEn: "Workflows (/)",
    descVi: "Tạo lệnh / tùy chỉnh kèm mẫu prompt {{input}} và ẩn/hiện các lệnh mặc định.",
    descEn: "Create custom / slash workflows with {{input}} templates and toggle built-in commands.",
    keywords: "slash commands workflows prompt template lenh nhanh /web /code /artifact",
    icon: <Slash className="h-4 w-4" />,
  },
  {
    id: "data",
    labelVi: "Dữ liệu & Lịch sử",
    labelEn: "Data & History",
    descVi: "Thống kê, sao lưu toàn bộ hội thoại (.json/.md) và dọn dẹp lịch sử chat ngoài.",
    descEn: "Stats, export all standalone chats (.json/.md), and bulk history cleanup.",
    keywords: "data history export json markdown backup delete clear cleanup du lieu lich su xoa xuat",
    icon: <Database className="h-4 w-4" />,
  },
];

export function ChatSettingsModal({
  open,
  suspendEscape = false,
  initialTab = "general",
  locale,
  appSettings,
  saveStatus,
  providers,
  assistants,
  projects,
  onClose,
  onUpdateSettings,
  onAddProvider,
  onEditProvider,
  onCloneProvider,
  onDeleteProvider,
  onSetDefaultProvider,
  onCreateAssistant,
  onEditAssistant,
  onDuplicateAssistant,
  onDeleteAssistant,
  onCreateProject,
  onEditProject,
  onDeleteProject,
  onExportAllChats,
  onBulkDeleteSessions,
  onSkillsChanged,
}: ChatSettingsModalProps) {
  const isVi = locale === "vi";
  const [activeTab, setActiveTab] = useState<ChatSettingsTabId>(initialTab);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setSearch("");
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || suspendEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, suspendEscape, onClose]);

  const filteredTabs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return TABS;
    return TABS.filter(
      (t) =>
        t.labelVi.toLowerCase().includes(q) ||
        t.labelEn.toLowerCase().includes(q) ||
        t.keywords.includes(q)
    );
  }, [search]);

  useEffect(() => {
    if (
      filteredTabs.length > 0 &&
      !filteredTabs.some((t) => t.id === activeTab)
    ) {
      setActiveTab(filteredTabs[0].id);
    }
  }, [activeTab, filteredTabs]);

  if (!open) return null;

  const currentTabDef = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-2 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex h-[88vh] max-h-[760px] w-full max-w-4xl flex-col md:flex-row overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Navigation Rail */}
        <aside
          className="flex flex-col border-b md:border-b-0 md:border-r md:w-60 shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="px-4 pt-4 pb-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings2
                  className="h-4 w-4"
                  style={{ color: "var(--accent)" }}
                />
                <h2 className="text-sm font-bold tracking-tight">
                  {isVi ? "Cài đặt Chat AI" : "AI Chat Settings"}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="md:hidden rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
                style={{ color: "var(--text-secondary)" }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isVi ? "Tìm cài đặt..." : "Filter settings..."}
                className="w-full rounded-xl pl-8 pr-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto px-2.5 pb-2.5 md:flex-1">
            {filteredTabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap md:whitespace-normal text-left cursor-pointer transition-colors shrink-0"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span className="shrink-0">{tab.icon}</span>
                  <span className="truncate">
                    {isVi ? tab.labelVi : tab.labelEn}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Subtle link to Global System Settings */}
          <div
            className="hidden md:block border-t p-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Link
              href={
                activeTab === "skills" || activeTab === "data"
                  ? `/settings?tab=chat-${activeTab}`
                  : activeTab === "appearance"
                  ? "/settings?tab=chat-appearance"
                  : activeTab === "tools" || activeTab === "plugins"
                    ? "/settings?tab=chat-tools"
                    : activeTab === "rules"
                      ? "/settings?tab=chat-rules"
                      : activeTab === "workflows"
                        ? "/settings?tab=chat-workflows"
                        : activeTab === "models"
                          ? "/settings?tab=ai"
                          : "/settings?tab=chat-general"
              }
              onClick={onClose}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-elevated)]"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{isVi ? "Mở trong Settings Hub" : "Open in Settings Hub"}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>

        {/* Right Detail Content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Sticky Header */}
          <div
            className="flex items-start justify-between gap-3 border-b px-5 py-4 shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold truncate">
                  {isVi ? currentTabDef.labelVi : currentTabDef.labelEn}
                </h3>
                {saveStatus === "saving" && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>{isVi ? "Đang lưu..." : "Saving..."}</span>
                  </span>
                )}
                {saveStatus === "saved" && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                    style={{
                      backgroundColor: "rgba(16,185,129,0.14)",
                      color: "#10b981",
                    }}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>{isVi ? "Đã lưu" : "Saved"}</span>
                  </span>
                )}
              </div>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? currentTabDef.descVi : currentTabDef.descEn}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="hidden md:inline-flex rounded-xl p-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--text-secondary)" }}
              title="Esc"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 min-h-0">
            {activeTab === "general" && (
              <ChatSettingsGeneralTab
                appSettings={appSettings}
                locale={locale}
                onUpdate={onUpdateSettings}
              />
            )}

            {activeTab === "appearance" && (
              <ChatSettingsAppearanceTab
                appSettings={appSettings}
                locale={locale}
                onUpdate={onUpdateSettings}
              />
            )}

            {activeTab === "models" && (
              <ChatSettingsModelsTab
                providers={providers}
                appSettings={appSettings}
                locale={locale}
                onUpdateSettings={onUpdateSettings}
                onAddProvider={onAddProvider}
                onEditProvider={onEditProvider}
                onCloneProvider={onCloneProvider}
                onDeleteProvider={onDeleteProvider}
                onSetDefaultProvider={onSetDefaultProvider}
              />
            )}

            {activeTab === "tools" && (
              <ChatSettingsToolsTab
                appSettings={appSettings}
                locale={locale}
                onUpdate={onUpdateSettings}
              />
            )}

            {activeTab === "rules" && (
              <ChatSettingsRulesTab
                appSettings={appSettings}
                assistants={assistants}
                projects={projects}
                locale={locale}
                onUpdateSettings={onUpdateSettings}
                onCreateAssistant={onCreateAssistant}
                onEditAssistant={onEditAssistant}
                onDuplicateAssistant={onDuplicateAssistant}
                onDeleteAssistant={onDeleteAssistant}
                onCreateProject={onCreateProject}
                onEditProject={onEditProject}
                onDeleteProject={onDeleteProject}
              />
            )}

            {activeTab === "plugins" && <ChatPluginsPanel locale={locale} />}

            {activeTab === "skills" && (
              <ChatSettingsSkillsTab
                locale={locale}
                onSkillsChanged={onSkillsChanged}
              />
            )}

            {activeTab === "workflows" && (
              <ChatSettingsWorkflowsTab
                appSettings={appSettings}
                locale={locale}
                onUpdate={onUpdateSettings}
              />
            )}

            {activeTab === "data" && (
              <ChatSettingsDataTab
                locale={locale}
                onExportAll={onExportAllChats}
                onBulkDelete={onBulkDeleteSessions}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
