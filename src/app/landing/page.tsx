import type { Metadata } from "next";
import { LandingPage } from "@/features/landing";

export const metadata: Metadata = {
  title: "PageWise — Hướng dẫn chi tiết & Không gian học tập chủ động 5 Trụ cột",
  description:
    "Không gian học tập Local-First bền vững 20 năm: đọc đa định dạng, phiên học Fading Scaffold (/study), trung tâm Năng lực 5 trụ cột (/mastery), Artifact Studio, Code Sandbox, Notes Canvas và gói mở pwkb-v1.",
  openGraph: {
    title: "PageWise — 20-Year Local-First AI Learning Workspace & Interactive Handbook",
    description:
      "Deep reading, Fading Scaffold study sessions, 5-pillar Mastery hub, Artifact Studio, Code Sandbox, and open pwkb-v1 knowledge sovereignty.",
    type: "website",
  },
};

export default function PageWiseLandingRoute() {
  return <LandingPage />;
}
