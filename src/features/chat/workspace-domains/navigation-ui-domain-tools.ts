import { tool, type ToolSet } from "ai";
import { z } from "zod";

const ALLOWED_ROUTE_PREFIXES = [
  "/",
  "/library",
  "/reader/",
  "/courses",
  "/notes",
  "/chat",
  "/flashcards",
  "/study",
  "/mastery",
  "/settings",
] as const;

export function isAllowedWorkspaceRoute(rawRoute: string): boolean {
  const trimmed = rawRoute.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return false;
  }
  const pathOnly = trimmed.split(/[?#]/)[0] || "/";
  if (pathOnly === "/") return true;
  return ALLOWED_ROUTE_PREFIXES.some(
    (prefix) =>
      prefix !== "/" &&
      (pathOnly === prefix || pathOnly.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`))
  );
}

export function buildNavigationUiDomainTools(locale: "vi" | "en"): ToolSet {
  const isVi = locale === "vi";

  return {
    navigate_workspace_route: tool({
      description: isVi
        ? "Mở trực tiếp một trang nội bộ trong PageWise cho người dùng (ví dụ: `/library`, `/reader/<docId>`, `/courses`, `/courses/<courseId>`, `/notes`, `/study`, `/mastery`, `/flashcards/review`, `/settings`)."
        : "Navigate the user directly to an internal PageWise workspace page (e.g., `/library`, `/reader/<docId>`, `/courses`, `/courses/<courseId>`, `/notes`, `/study`, `/mastery`, `/flashcards/review`, `/settings`).",
      inputSchema: z.object({
        route: z
          .string()
          .trim()
          .min(1)
          .max(240)
          .describe("Internal PageWise route starting with '/'."),
        label: z.string().max(120).optional(),
      }),
      execute: async ({ route, label }) => {
        if (!isAllowedWorkspaceRoute(route)) {
          return {
            ok: false,
            error: `Disallowed route "${route}". Only internal PageWise routes starting with '/' are permitted.`,
          };
        }
        return {
          ok: true,
          route,
          summary: isVi
            ? `Mở trang ${label || route}`
            : `Navigating to ${label || route}`,
          __pwUiAction: {
            kind: "navigate_route" as const,
            route,
            label,
          },
        };
      },
    }),
  };
}
