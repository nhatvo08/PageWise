import type { JsonCanvasNode } from "@/contracts";

export interface PlaceholderContext {
  pageTitle?: string;
  canvasTitle?: string;
  date?: string;
}

/**
 * Draw.io-compatible dynamic placeholder substitution (`%key%`).
 * Supports built-ins (`%page%`, `%title%`, `%date%`, `%id%`, `%tags%`)
 * plus every custom key-value entry stored in `node.pwData` (`Ctrl+M`).
 */
export function resolvePlaceholders(
  raw: string | undefined,
  node: Pick<JsonCanvasNode, "id" | "pwData" | "pwTags">,
  ctx?: PlaceholderContext
): string {
  if (!raw || !raw.includes("%")) return raw ?? "";
  const builtins: Record<string, string> = {
    id: node.id,
    page: ctx?.pageTitle ?? "Page 1",
    title: ctx?.canvasTitle ?? "Canvas",
    date: ctx?.date ?? new Date().toISOString().slice(0, 10),
    tags: (node.pwTags ?? []).join(", "),
  };
  return raw.replace(/%([a-zA-Z0-9_.-]+)%/g, (match, key: string) => {
    if (node.pwData && Object.prototype.hasOwnProperty.call(node.pwData, key)) {
      return node.pwData[key];
    }
    const lower = key.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(builtins, lower)) {
      return builtins[lower];
    }
    return match;
  });
}
