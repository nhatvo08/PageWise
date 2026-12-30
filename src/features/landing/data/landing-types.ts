export type PreviewTabId =
  | "studio"
  | "study"
  | "mastery"
  | "artifacts"
  | "sandbox"
  | "notes";

export type QuickStartOsId = "windows" | "macos" | "linux" | "cli";
export type RouteCategoryId = "all" | "study" | "create" | "system";
export type CommandCategoryId = "all" | "chat" | "courses" | "epistemic" | "fts" | "shortcuts";

export interface NavChapterItem {
  id: string;
  label: string;
}

export interface RouteAtlasItem {
  route: string;
  title: string;
  category: Exclude<RouteCategoryId, "all">;
  modeBadge: string;
  summary: string;
  highlights: string[];
  ctaLabel: string;
}

export interface PillarItem {
  number: string;
  code: string;
  title: string;
  tagline: string;
  desc: string;
  routeHref: string;
  routeLabel: string;
  capabilities: string[];
  highlightMetric: string;
}

export interface HandbookChapter {
  id: string;
  number: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  routeHref: string;
  routeLabel: string;
  callouts: { label: string; value: string }[];
  steps: { title: string; detail: string }[];
  proTip: string;
}

export interface CommandRefItem {
  syntax: string;
  category: Exclude<CommandCategoryId, "all">;
  scope: string;
  desc: string;
}

export interface LandingCopy {
  nav: {
    brandSub: string;
    openWorkspace: string;
    themeLabel: string;
    langToggleAria: string;
    chapters: NavChapterItem[];
  };
  hero: {
    badge: string;
    titleStart: string;
    titleEmphasis: string;
    titleEnd: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    formatsLabel: string;
    trustPoints: string[];
    previewTabs: {
      id: PreviewTabId;
      label: string;
      badge: string;
    }[];
  };
  appMap: {
    eyebrow: string;
    title: string;
    subtitle: string;
    modesTitle: string;
    studyModeTitle: string;
    studyModeDesc: string;
    studyModeRoutes: string[];
    workspaceModeTitle: string;
    workspaceModeDesc: string;
    workspaceModeRoutes: string[];
    filterLabels: Record<RouteCategoryId, string>;
    routes: RouteAtlasItem[];
    firstRunTitle: string;
    firstRunSubtitle: string;
    firstRunSteps: { step: string; title: string; desc: string }[];
  };
  pillars: {
    eyebrow: string;
    title: string;
    subtitle: string;
    quote: string;
    items: PillarItem[];
  };
  handbook: {
    eyebrow: string;
    title: string;
    subtitle: string;
    tipLabel: string;
    chapters: HandbookChapter[];
  };
  commands: {
    eyebrow: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    emptyText: string;
    filterLabels: Record<CommandCategoryId, string>;
    items: CommandRefItem[];
  };
  quickstart: {
    eyebrow: string;
    title: string;
    subtitle: string;
    stats: { value: string; label: string }[];
    providersTitle: string;
    providersSubtitle: string;
    providers: { name: string; role: string; badge: string }[];
    installTitle: string;
    installSubtitle: string;
    copied: string;
    copy: string;
    updateLabel: string;
    updateCommand: string;
    updateWarning: string;
    extraToolsLabel: string;
    extraTools: { label: string; cmd: string; note: string }[];
    tabs: {
      id: QuickStartOsId;
      label: string;
      command: string;
      note: string;
    }[];
    handbookCalloutTitle: string;
    handbookCalloutDesc: string;
  };
  useCases: {
    eyebrow: string;
    title: string;
    subtitle: string;
    personas: {
      role: string;
      headline: string;
      desc: string;
      bullets: string[];
      ctaHref: string;
      ctaLabel: string;
    }[];
    faqTitle: string;
    faqSubtitle: string;
    faqs: { q: string; a: string }[];
  };
  ctaFooter: {
    badge: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    quickLinksTitle: string;
    quickLinks: { label: string; href: string }[];
    stackNote: string;
    tagline: string;
  };
}
