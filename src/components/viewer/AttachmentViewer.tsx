import dynamic from "next/dynamic";
import { documentViewerRegistry } from "@/core";
import type { AttachmentProps } from "./AttachmentPanel";
const viewers = {
  xlsx: dynamic<AttachmentProps>(() => import("./SpreadsheetViewer"), { ssr: false }),
  image: dynamic<AttachmentProps>(() => import("./ImageStudyViewer"), { ssr: false }),
  audio: dynamic<AttachmentProps>(() => import("./LocalMediaViewer"), { ssr: false }),
  code: dynamic<AttachmentProps>(() => import("./CodeDocumentViewer"), { ssr: false }),
  file: dynamic<AttachmentProps>(() => import("./GenericFileViewer"), { ssr: false }),
};
for (const [id, component] of Object.entries(viewers)) {
  if (!documentViewerRegistry.has(id))
    documentViewerRegistry.register({
      id,
      label: id,
      supportedTypes: id === "audio" ? ["audio", "video"] : id === "xlsx" ? ["xlsx", "csv"] : [id],
      component,
    });
}
export function attachmentViewer(type: string) {
  const id = type === "csv" ? "xlsx" : type === "video" ? "audio" : type;
  if (Object.hasOwn(viewers, id)) return documentViewerRegistry.require(id).component as React.ComponentType<AttachmentProps>;
}
