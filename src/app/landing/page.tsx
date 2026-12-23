import type { Metadata } from "next";
import { LandingPage } from "@/features/landing";

export const metadata: Metadata = {
  title: "PageWise — Không gian đọc sâu & học tập chủ động tích hợp AI",
  description:
    "Không gian học tập Local-First tích hợp AI: đọc đa định dạng (PDF, EPUB, PPTX, DOCX, Markdown, YouTube), hỏi đáp RAG có trích dẫn, Notes Canvas, Artifact Studio và thẻ nhớ FSRS.",
  openGraph: {
    title: "PageWise — AI Deep Reading & Active Learning Workspace",
    description:
      "Turn every book, deck, and video into living knowledge with local SQLite Hybrid RAG, Canvas notes, Artifact Studio, and FSRS spaced repetition.",
    type: "website",
  },
};

export default function PageWiseLandingRoute() {
  return <LandingPage />;
}
