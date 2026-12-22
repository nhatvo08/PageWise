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
        background: "#10131a",
        primaryColor: "#1a2436",
        primaryTextColor: "#f2f4f8",
        primaryBorderColor: "#8db4ff",
        secondaryColor: "#141821",
        secondaryTextColor: "#e2e8f0",
        secondaryBorderColor: "#3b527a",
        tertiaryColor: "#181d29",
        tertiaryTextColor: "#f2f4f8",
        tertiaryBorderColor: "#2b3447",
        lineColor: "#667085",
        textColor: "#f2f4f8",
        mainBkg: "#1a2436",
        nodeBorder: "#8db4ff",
        clusterBkg: "#0d1016",
        clusterBorder: "#1c2230",
        titleColor: "#f2f4f8",
        edgeLabelBackground: "#141821",
        actorBkg: "#141821",
        actorBorder: "#8db4ff",
        actorTextColor: "#f2f4f8",
        signalColor: "#98a2b3",
        signalTextColor: "#f2f4f8",
        labelBoxBkgColor: "#141821",
        labelBoxBorderColor: "#2b3447",
        labelTextColor: "#f2f4f8",
        noteBkgColor: "#1b212e",
        noteBorderColor: "#3b527a",
        noteTextColor: "#f2f4f8",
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
      background: "#fbfcfd",
      primaryColor: "#eff6ff",
      primaryTextColor: "#0f172a",
      primaryBorderColor: "#2563eb",
      secondaryColor: "#f3f5f8",
      secondaryTextColor: "#0f172a",
      secondaryBorderColor: "#64748b",
      tertiaryColor: "#f8fafc",
      tertiaryTextColor: "#0f172a",
      tertiaryBorderColor: "#cbd3e1",
      lineColor: "#64748b",
      textColor: "#0f172a",
      mainBkg: "#eff6ff",
      nodeBorder: "#2563eb",
      clusterBkg: "#f3f5f8",
      clusterBorder: "#e4e8f0",
      titleColor: "#0f172a",
      edgeLabelBackground: "#ffffff",
      actorBkg: "#ffffff",
      actorBorder: "#2563eb",
      actorTextColor: "#0f172a",
      signalColor: "#475569",
      signalTextColor: "#0f172a",
      noteBkgColor: "#eff6ff",
      noteBorderColor: "#93c5fd",
      noteTextColor: "#1e3a8a",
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
