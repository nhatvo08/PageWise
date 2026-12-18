import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PageWise — AI Active Learning",
    short_name: "PageWise",
    description:
      "Local-first deep reading, FSRS spaced repetition, and AI study workspace.",
    start_url: "/flashcards/review",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f8fafc",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
    shortcuts: [
      {
        name: "Daily FSRS Review",
        short_name: "Review",
        url: "/flashcards/review",
      },
      {
        name: "Courses",
        short_name: "Courses",
        url: "/courses",
      },
      {
        name: "Notes Hub",
        short_name: "Notes",
        url: "/notes",
      },
      {
        name: "Library",
        short_name: "Library",
        url: "/",
      },
    ],
  };
}
