import { createRegistry } from "../registry";

/**
 * Socket 5: Studio & Learning Generators Registry.
 * Plug new learning outputs (flashcards, quiz, mindmap, audio, summary, etc.)
 * without extending giant switch statements inside service files.
 */

export type StudioOutputFormat =
  | "markdown"
  | "mermaid"
  | "flashcards"
  | "quiz"
  | "audio"
  | "custom";

export interface StudioGeneratorPlugin<
  TInput = Record<string, unknown>,
  TOutput = unknown,
> {
  readonly id: string;
  readonly format: StudioOutputFormat;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi?: string;
  readonly descEn?: string;
  readonly order?: number;
  generate: (input: TInput) => Promise<TOutput>;
}

export const studioGeneratorRegistry =
  createRegistry<StudioGeneratorPlugin>("studio-generators");
