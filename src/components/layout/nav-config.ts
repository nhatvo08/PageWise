import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Brain,
  FolderKanban,
  StickyNote,
  MessageSquareText,
  Layers,
  PlayCircle,
  Settings,
  Upload,
  FilePlus2,
  MessageSquarePlus,
  FolderPlus,
  Target,
  TerminalSquare,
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
export const STUDY_PRIMARY_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "today",
    href: "/",
    labelKey: "navToday",
    icon: Target,
    section: "primary",
    exact: true,
    keywords: ["today", "dashboard", "hom nay"],
  },
  {
    id: "study",
    href: "/study",
    labelKey: "navStudySession",
    icon: PlayCircle,
    section: "primary",
    keywords: ["study", "session", "review", "phien hoc", "on tap"],
  },
  {
    id: "mastery",
    href: "/mastery",
    labelKey: "navMastery",
    icon: Brain,
    section: "primary",
    keywords: ["mastery", "concepts", "diagnostics", "nang luc", "khai niem", "lo hong"],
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
    id: "library",
    href: "/library",
    labelKey: "navLibrary",
    icon: BookOpen,
    section: "primary",
    keywords: ["books", "documents", "pdf", "thu vien", "sach", "tai lieu"],
  },
];

export const PRIMARY_NAV_ITEMS: NavItemConfig[] = [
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
    id: "flashcards",
    href: "/flashcards",
    labelKey: "navFlashcards",
    descriptionKey: "navFlashcardsDesc",
    icon: Layers,
    section: "primary",
    keywords: ["fsrs", "spaced repetition", "review", "the nho", "on tap"],
  },
  {
    id: "chat",
    href: "/chat",
    labelKey: "navChat",
    icon: MessageSquareText,
    section: "primary",
    keywords: ["ai", "assistant", "hoi dap", "tro chuyen"],
  },
  {
    id: "sandbox",
    href: "/sandbox",
    labelKey: "navSandbox",
    icon: TerminalSquare,
    section: "primary",
    keywords: ["sandbox", "ide", "python", "code", "terminal", "lap trinh"],
  },
];

export const MORE_NAV_ITEMS: NavItemConfig[] = [];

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
    href: "/library?upload=1",
    labelKey: "navQuickUpload",
    descriptionKey: "navQuickUploadDesc",
    icon: Upload,
    keywords: ["upload", "import", "pdf", "tai len", "nhap tai lieu"],
  },
  {
    id: "quick-note",
    href: "/notes?new=1",
    labelKey: "navQuickNewNote",
    descriptionKey: "navQuickNewNoteDesc",
    icon: FilePlus2,
    keywords: ["note", "write", "ghi chu moi"],
  },
  {
    id: "quick-chat",
    href: "/chat?new=1",
    labelKey: "navQuickNewChat",
    descriptionKey: "navQuickNewChatDesc",
    icon: MessageSquarePlus,
    keywords: ["chat", "ask ai", "hoi ai"],
  },
  {
    id: "quick-course",
    href: "/courses?new=1",
    labelKey: "navQuickNewCourse",
    descriptionKey: "navQuickNewCourseDesc",
    icon: FolderPlus,
    keywords: ["course", "collection", "mon hoc moi"],
  },
  {
    id: "quick-sandbox",
    href: "/sandbox?new=1",
    labelKey: "navQuickNewSandbox",
    descriptionKey: "navQuickNewSandboxDesc",
    icon: TerminalSquare,
    keywords: ["sandbox", "python", "ide", "code", "lap trinh"],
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
  if (pathname === "/sandbox" || pathname.startsWith("/sandbox/")) return true;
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
