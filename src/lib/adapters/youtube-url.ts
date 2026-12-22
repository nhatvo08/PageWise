// Shared by the import forms, server and reader. Only the validated ID goes into embeds.
export function youtubeHost(url: URL) {
  return ["youtu.be", "youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"]
    .includes(url.hostname.replace(/^www\./, ""));
}

// The library only loads metadata. The reader can also verify the timed sections.
export function studyVideoId(doc: {
  fileType: string;
  tags: string[];
  sourceUrl?: string | null;
  sections?: { unitLabel: string }[];
}) {
  if (doc.fileType !== "md" || !doc.tags.includes("youtube") || !doc.sourceUrl) return null;
  if (doc.sections && !/^\d+:\d\d/.test(doc.sections[0]?.unitLabel)) return null;
  return extractYouTubeVideoId(doc.sourceUrl);
}

export function extractYouTubeVideoId(raw: string): string | null {
  try {
    const value = raw.trim();
    const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value.replace(/^\/\//, ""));
    if (!youtubeHost(url) || url.username || url.password || url.port || /[\\\r\n]/.test(value)) return null;
    const path = url.pathname.replace(/\/$/, "");
    const id = url.hostname.replace(/^www\./, "") === "youtu.be" ? path.slice(1)
      : path === "/watch" ? url.searchParams.get("v")
      : /^\/(?:embed|shorts|live)\/([^/]+)$/.exec(path)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
