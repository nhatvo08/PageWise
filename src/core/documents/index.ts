import { createRegistry } from "../registry";

/**
 * Socket 4: Document Format, Adapter & Viewer Registry.
 * Single place to declare new file formats, ingestion parsers, and viewer bindings.
 */

export interface DocumentFormatDescriptor {
  readonly id: string; // e.g. "pdf", "md", "docx"
  readonly extensions: readonly string[]; // lowercase without dot, e.g. ["md", "markdown", "mdx"]
  readonly mimeTypes: readonly string[];
  readonly label: string;
  readonly unitLabelVi?: string;
  readonly unitLabelEn?: string;
  readonly supportsVision?: boolean;
  readonly supportsToc?: boolean;
  readonly viewerId?: string;
}

export interface DocumentAdapterPlugin<TResult = unknown> {
  readonly id: string;
  readonly supportedTypes: readonly string[];
  parse: (
    buffer: Buffer,
    fileName: string,
    sourceUrl?: string
  ) => Promise<TResult>;
}

export interface DocumentViewerPlugin<TComponent = unknown> {
  readonly id: string;
  readonly supportedTypes: readonly string[];
  readonly label: string;
  readonly order?: number;
  readonly component: TComponent;
}

export const documentFormatRegistry =
  createRegistry<DocumentFormatDescriptor>("document-formats");
export const documentAdapterRegistry =
  createRegistry<DocumentAdapterPlugin>("document-adapters");
export const documentViewerRegistry =
  createRegistry<DocumentViewerPlugin>("document-viewers");

export function detectFormatByFileName(
  fileName: string,
  registry = documentFormatRegistry
): DocumentFormatDescriptor | null {
  const dot = fileName.lastIndexOf(".");
  if (dot < 0 || dot === fileName.length - 1) return null;
  const ext = fileName.slice(dot + 1).toLowerCase();
  return (
    registry.list().find((fmt) => fmt.extensions.includes(ext)) ?? null
  );
}
