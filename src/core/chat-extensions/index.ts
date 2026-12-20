import { createRegistry } from "../registry";

/**
 * Socket 3: Chat Extensions Registry (Slash Commands, @Mentions, Context Providers).
 * Add new commands, mention sources, or context injectors without editing composers.
 */

export type ChatLocale = "vi" | "en";
export type ChatExtensionSurface = "reader" | "standalone" | "course" | "all";

export interface SlashCommandPlugin<TRuntimePatch = Record<string, unknown>> {
  readonly id: string;
  readonly command: string; // e.g. "/summarize"
  readonly surfaces?: readonly ChatExtensionSurface[];
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly runtimePatch?: Partial<TRuntimePatch>;
  readonly overrideScope?: "unit" | "book";
  readonly capturePageIfPossible?: boolean;
  buildPrompt: (arg: string, locale: ChatLocale, currentUnit: number) => string;
}

export interface MentionItem {
  id: string;
  kind: string;
  label: string;
  subtitle?: string;
  token: string;
}

export interface MentionProviderPlugin<TQueryContext = Record<string, unknown>> {
  readonly id: string;
  readonly kind: string;
  readonly prefix?: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly order?: number;
  search: (query: string, ctx: TQueryContext) => Promise<MentionItem[]> | MentionItem[];
}

export interface ContextProviderPlugin<
  TContextInput = Record<string, unknown>,
  TContextResult = string,
> {
  readonly id: string;
  readonly surfaces: readonly ChatExtensionSurface[];
  readonly order?: number;
  isEnabled?: (input: TContextInput) => boolean;
  resolve: (input: TContextInput) => Promise<TContextResult | null> | TContextResult | null;
}

export const slashCommandRegistry =
  createRegistry<SlashCommandPlugin>("slash-commands");
export const mentionProviderRegistry =
  createRegistry<MentionProviderPlugin>("mention-providers");
export const contextProviderRegistry =
  createRegistry<ContextProviderPlugin>("context-providers");

export function matchRegisteredSlashCommand(
  rawInput: string,
  surface: Exclude<ChatExtensionSurface, "all"> = "reader",
  registry = slashCommandRegistry
): { cmd: SlashCommandPlugin; arg: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith("/")) return null;
  const firstSpace = trimmed.indexOf(" ");
  const token = (firstSpace >= 0 ? trimmed.slice(0, firstSpace) : trimmed).toLowerCase();
  const arg = firstSpace >= 0 ? trimmed.slice(firstSpace + 1).trim() : "";

  const cmd = registry.list().find((entry) => {
    const allowed = entry.surfaces ?? ["all"];
    return (
      entry.command.toLowerCase() === token &&
      (allowed.includes("all") || allowed.includes(surface))
    );
  });
  return cmd ? { cmd, arg } : null;
}
