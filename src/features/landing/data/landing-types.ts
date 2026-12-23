export type PreviewTabId = "studio" | "artifacts" | "notes" | "fsrs";
export type QuickStartOsId = "windows" | "unix" | "terminal";

export interface LandingCopy {
  nav: {
    features: string;
    workflow: string;
    architecture: string;
    useCases: string;
    openWorkspace: string;
    themeLabel: string;
    langToggleAria: string;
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
  bento: {
    eyebrow: string;
    title: string;
    subtitle: string;
    cards: {
      reader: {
        tag: string;
        title: string;
        desc: string;
        formats: string[];
      };
      courses: {
        tag: string;
        title: string;
        desc: string;
        sampleDocs: string[];
        sampleBadge: string;
      };
      notes: {
        tag: string;
        title: string;
        desc: string;
        sampleQuery: string;
      };
      fsrs: {
        tag: string;
        title: string;
        desc: string;
        retentionLabel: string;
        dueLabel: string;
      };
      artifacts: {
        tag: string;
        title: string;
        desc: string;
        types: string[];
      };
      video: {
        tag: string;
        title: string;
        desc: string;
        timestampLabel: string;
        captionSample: string;
      };
    };
  };
  workflow: {
    eyebrow: string;
    title: string;
    subtitle: string;
    steps: {
      number: string;
      title: string;
      shortTitle: string;
      desc: string;
      highlights: string[];
      routeHref: string;
      routeLabel: string;
    }[];
  };
  architecture: {
    eyebrow: string;
    title: string;
    subtitle: string;
    pillars: {
      title: string;
      desc: string;
      metric: string;
    }[];
    providersTitle: string;
    providersSubtitle: string;
    providers: {
      name: string;
      role: string;
      badge: string;
    }[];
    quickstart: {
      title: string;
      subtitle: string;
      copied: string;
      copy: string;
      tabs: {
        id: QuickStartOsId;
        label: string;
        command: string;
        note: string;
      }[];
    };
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
    faqs: {
      q: string;
      a: string;
    }[];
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
