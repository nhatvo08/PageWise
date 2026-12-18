import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  BookOpen,
  FolderKanban,
  StickyNote,
  MessageSquareText,
  Layers,
  Settings,
  Upload,
  FilePlus2,
  MessageSquarePlus,
  FolderPlus,
} from "lucide-react";
import type { TranslationKey } from "@/lib/i18n/translations";

export type NavSection = "primary" | "more" | "utility";

export interface NavItemConfig {
  id: string;
  href: string;
  labelKey: TranslationKey;
  descriptionKey?: TranslationKey;
  icon: LucideIcon;
  section: NavSection;
  exact?: boolean;
  keywords?: string[];
}

export interface QuickCreateActionConfig {
  id: string;
  href: string;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  icon: LucideIcon;
  keywords?: string[];
}

/**
 * Single source of truth for global navigation.
 * To add a future module, append an entry to MORE_NAV_ITEMS (or PRIMARY_NAV_ITEMS).
 * It will automatically appear in TopNav, the "More" menu, MobileNavDrawer, and Ctrl+K.
 */
export const PRIMARY_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "dashboard",
    href: "/",
    labelKey: "navDashboard",
    icon: LayoutDashboard,
    section: "primary",
    exact: true,
    keywords: ["home", "overview", "tong quan", "dashboard"],
  },
  {
    id: "library",
    href: "/library",
    labelKey: "navLibrary",
    icon: BookOpen,
    section: "primary",
    keywords: ["books", "documents", "pdf", "thu vien", "sach", "tai lieu"],
  },
  {
    id: "courses",
    href: "/courses",
    labelKey: "navCourses",
    icon: FolderKanban,
    section: "primary",
    keywords: ["collections", "rag", "exam", "mon hoc", "khoa hoc"],
  },
  {
    id: "notes",
    href: "/notes",
    labelKey: "navNotes",
    icon: StickyNote,
    section: "primary",
    keywords: ["vault", "markdown", "graph", "canvas", "ghi chu"],
  },
  {
    id: "chat",
    href: "/chat",
    labelKey: "navChat",
    icon: MessageSquareText,
    section: "primary",
    keywords: ["ai", "assistant", "hoi dap", "tro chuyen"],
  },
];

export const MORE_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "flashcards",
    href: "/flashcards",
    labelKey: "navFlashcards",
    descriptionKey: "navFlashcardsDesc",
    icon: Layers,
    section: "more",
    keywords: ["fsrs", "spaced repetition", "review", "the nho", "on tap"],
  },
];

export const SETTINGS_NAV_ITEM: NavItemConfig = {
  id: "settings",
  href: "/settings",
  labelKey: "navSettings",
  icon: Settings,
  section: "utility",
  keywords: ["preferences", "api key", "providers", "cai dat", "cau hinh"],
};

export const ALL_NAV_ITEMS: NavItemConfig[] = [
  ...PRIMARY_NAV_ITEMS,
  ...MORE_NAV_ITEMS,
  SETTINGS_NAV_ITEM,
];

export const QUICK_CREATE_ACTIONS: QuickCreateActionConfig[] = [
  {
    id: "quick-upload",
    href: "/library",
    labelKey: "navQuickUpload",
    descriptionKey: "navQuickUploadDesc",
    icon: Upload,
    keywords: ["upload", "import", "pdf", "tai len", "nhap tai lieu"],
  },
  {
    id: "quick-note",
    href: "/notes",
    labelKey: "navQuickNewNote",
    descriptionKey: "navQuickNewNoteDesc",
    icon: FilePlus2,
    keywords: ["note", "write", "ghi chu moi"],
  },
  {
    id: "quick-chat",
    href: "/chat",
    labelKey: "navQuickNewChat",
    descriptionKey: "navQuickNewChatDesc",
    icon: MessageSquarePlus,
    keywords: ["chat", "ask ai", "hoi ai"],
  },
  {
    id: "quick-course",
    href: "/courses",
    labelKey: "navQuickNewCourse",
    descriptionKey: "navQuickNewCourseDesc",
    icon: FolderPlus,
    keywords: ["course", "collection", "mon hoc moi"],
  },
];

export function isNavItemActive(
  pathname: string,
  item: Pick<NavItemConfig, "href" | "exact">
): boolean {
  if (item.exact || item.href === "/") {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Workspace pages use full-bleed edge-to-edge layouts; content pages use max-w-7xl.
 */
export function isFullBleedWorkspacePath(pathname: string): boolean {
  if (pathname === "/chat" || pathname.startsWith("/chat/")) return true;
  if (pathname === "/notes" || pathname.startsWith("/notes/")) return true;
  if (pathname.startsWith("/courses/") && pathname !== "/courses/") return true;
  return false;
}

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}
