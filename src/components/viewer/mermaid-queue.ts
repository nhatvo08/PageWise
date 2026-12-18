"use client";

import type { ThemeMode } from "@/components/providers/AppProvider";

// Global in-memory SVG cache & single serialized render queue shared across all
// diagram surfaces (Read view, Mindmap panel, Notes, AI Chat, Vision) so
// concurrent renders never race on Mermaid's global singleton configuration.
const svgCache = new Map<string, string>();
let renderQueue: Promise<void> = Promise.resolve();
let mermaidCounter = 0;

/**
 * Kept for backwards-compatible call sites; all diagrams now share one unified,
 * polished Mermaid visual theme across the entire app.
 */
export type MermaidStyleVariant = "block" | "mindmap" | "unified";

function getUnifiedMermaidThemeConfig(theme: ThemeMode) {
  const sharedLayout = {
    flowchart: {
      curve: "basis" as const,
      htmlLabels: true,
      padding: 16,
      nodeSpacing: 44,
      rankSpacing: 58,
      useMaxWidth: false,
      wrappingWidth: 220,
    },
    mindmap: {
      padding: 16,
      useMaxWidth: false,
      maxNodeWidth: 220,
    },
    sequence: {
      mirrorActors: false,
      useMaxWidth: false,
      boxMargin: 10,
      messageMargin: 36,
    },
    er: {
      useMaxWidth: false,
    },
    state: {
      useMaxWidth: false,
    },
    class: {
      useMaxWidth: false,
    },
    gantt: {
      useMaxWidth: false,
    },
  };

  if (theme === "dark") {
    return {
      theme: "base" as const,
      ...sharedLayout,
      themeVariables: {
        darkMode: true,
        fontSize: "14px",
        background: "#1c1b19",
        primaryColor: "#21382f",
        primaryTextColor: "#eceae4",
        primaryBorderColor: "#5fa88a",
        secondaryColor: "#252936",
        secondaryTextColor: "#e6e4de",
        secondaryBorderColor: "#6384b8",
        tertiaryColor: "#2c2821",
        tertiaryTextColor: "#eceae4",
        tertiaryBorderColor: "#b8965c",
        lineColor: "#8f9894",
        textColor: "#eceae4",
        mainBkg: "#21382f",
        nodeBorder: "#5fa88a",
        clusterBkg: "#1e1d1a",
        clusterBorder: "#3e3c37",
        titleColor: "#eceae4",
        edgeLabelBackground: "#232220",
        actorBkg: "#232220",
        actorBorder: "#5fa88a",
        actorTextColor: "#eceae4",
        signalColor: "#a8a49b",
        signalTextColor: "#eceae4",
        labelBoxBkgColor: "#232220",
        labelBoxBorderColor: "#3e3c37",
        labelTextColor: "#eceae4",
        noteBkgColor: "#2c2821",
        noteBorderColor: "#b8965c",
        noteTextColor: "#eceae4",
      },
    };
  }

  if (theme === "sepia") {
    return {
      theme: "base" as const,
      ...sharedLayout,
      themeVariables: {
        darkMode: false,
        fontSize: "14px",
        background: "#fbf6eb",
        primaryColor: "#f0e3cf",
        primaryTextColor: "#2d2419",
        primaryBorderColor: "#8c5a34",
        secondaryColor: "#e6efe8",
        secondaryTextColor: "#25352b",
        secondaryBorderColor: "#5a7c67",
        tertiaryColor: "#f3eadb",
        tertiaryTextColor: "#2d2419",
        tertiaryBorderColor: "#b59d7a",
        lineColor: "#876d52",
        textColor: "#2d2419",
        mainBkg: "#f0e3cf",
        nodeBorder: "#8c5a34",
        clusterBkg: "#f5eedf",
        clusterBorder: "#c8b698",
        titleColor: "#2d2419",
        edgeLabelBackground: "#fbf6eb",
        actorBkg: "#fbf6eb",
        actorBorder: "#8c5a34",
        actorTextColor: "#2d2419",
        signalColor: "#5f503d",
        signalTextColor: "#2d2419",
        noteBkgColor: "#f3e6cc",
        noteBorderColor: "#b5925b",
        noteTextColor: "#2d2419",
      },
    };
  }

  return {
    theme: "base" as const,
    ...sharedLayout,
    themeVariables: {
      darkMode: false,
      fontSize: "14px",
      background: "#ffffff",
      primaryColor: "#eaf3ef",
      primaryTextColor: "#1a1917",
      primaryBorderColor: "#2c5f4b",
      secondaryColor: "#eef3fa",
      secondaryTextColor: "#1e293b",
      secondaryBorderColor: "#4b72a8",
      tertiaryColor: "#f8f6f1",
      tertiaryTextColor: "#1a1917",
      tertiaryBorderColor: "#c9c4b8",
      lineColor: "#6d7570",
      textColor: "#1a1917",
      mainBkg: "#eaf3ef",
      nodeBorder: "#2c5f4b",
      clusterBkg: "#f6f5f1",
      clusterBorder: "#d5d1c6",
      titleColor: "#1a1917",
      edgeLabelBackground: "#ffffff",
      actorBkg: "#ffffff",
      actorBorder: "#2c5f4b",
      actorTextColor: "#1a1917",
      signalColor: "#5c5952",
      signalTextColor: "#1a1917",
      noteBkgColor: "#fef8e7",
      noteBorderColor: "#d6b05c",
      noteTextColor: "#3b2f15",
    },
  };
}

export function getCachedMermaidSvg(
  code: string,
  theme: ThemeMode,
  _variant: MermaidStyleVariant = "unified"
): string | undefined {
  void _variant;
  return svgCache.get(`unified::${theme}::${code}`);
}

export function renderMermaidQueued(
  code: string,
  theme: ThemeMode,
  _variant: MermaidStyleVariant = "unified"
): Promise<string> {
  void _variant;
  const cacheKey = `unified::${theme}::${code}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise<string>((resolve, reject) => {
    renderQueue = renderQueue
      .catch(() => {})
      .then(async () => {
        let id = "";
        try {
          const hit = svgCache.get(cacheKey);
          if (hit) {
            resolve(hit);
            return;
          }
          const mermaid = (await import("mermaid")).default;
          const themeCfg = getUnifiedMermaidThemeConfig(theme);
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "strict",
            suppressErrorRendering: true,
            fontFamily: "var(--font-sans), Inter, system-ui, sans-serif",
            ...themeCfg,
          });

          id = `pw_mmd_${++mermaidCounter}_${Date.now()}`;
          const { svg } = await mermaid.render(id, code);
          svgCache.set(cacheKey, svg);
          resolve(svg);
        } catch (err) {
          if (id && typeof document !== "undefined") {
            const stray =
              document.getElementById(`d${id}`) || document.getElementById(id);
            stray?.remove();
          }
          reject(err);
        }
      });
  });
}
