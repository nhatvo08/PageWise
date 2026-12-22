import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  RenderTask,
} from "pdfjs-dist/types/src/display/api";

export type PdfDocumentLike = PDFDocumentProxy & {
  destroy?: () => Promise<void>;
};
export type PdfPageLike = PDFPageProxy;
export type PdfRenderTaskLike = RenderTask;
export type PdfLoadingTaskLike = PDFDocumentLoadingTask;
export type PdfTextLayerLike = {
  render: () => Promise<void>;
  cancel: () => void;
};
