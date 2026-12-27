"use client";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
const ViewerLoading = () => (
  <div className="flex h-64 items-center justify-center">
    <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--accent)" }} />
  </div>
);

// Dynamic code-splitting: only load the exact renderer needed for the opened document format!
export const PdfViewer = dynamic(() => import("./PdfViewer").then((m) => m.PdfViewer), { ssr: false, loading: ViewerLoading });
export const MarkdownViewer = dynamic(() => import("./MarkdownViewer").then((m) => m.MarkdownViewer), {
  ssr: false,
  loading: ViewerLoading,
});
export const YouTubeViewer = dynamic(() => import("./VideoStudyViewer").then((m) => m.YouTubeViewer), {
  ssr: false,
  loading: ViewerLoading,
});
export const HtmlSectionViewer = dynamic(() => import("./HtmlSectionViewer").then((m) => m.HtmlSectionViewer), {
  ssr: false,
  loading: ViewerLoading,
});
export const SmartWebViewer = dynamic(() => import("./web/SmartWebViewer").then((m) => m.SmartWebViewer), {
  ssr: false,
  loading: ViewerLoading,
});
export const PptxViewer = dynamic(() => import("./PptxViewer").then((m) => m.PptxViewer), { ssr: false, loading: ViewerLoading });
