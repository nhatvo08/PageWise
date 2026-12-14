import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestDocument } from "@/lib/adapters";

const importUrlSchema = z.object({
  url: z.string().url(),
  folder: z.string().optional().default(""),
  tags: z.array(z.string()).optional().default([]),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = importUrlSchema.parse(body);

    const parsedUrl = new URL(parsed.url);
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return NextResponse.json(
        { error: "Only HTTP and HTTPS URLs are supported" },
        { status: 400 }
      );
    }

    const res = await fetch(parsed.url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; PageWise/1.0; +https://localhost)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Failed to fetch URL (HTTP ${res.status})` },
        { status: 400 }
      );
    }

    const html = await res.text();
    const hostName = parsedUrl.hostname.replace(/^www\./, "");
    const pathSlug = parsedUrl.pathname
      .split("/")
      .filter(Boolean)
      .pop() || hostName;
    const fileName = `${pathSlug.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60)}.html`;

    const result = await ingestDocument({
      buffer: Buffer.from(html, "utf8"),
      fileName,
      fileType: "html",
      sourceUrl: parsed.url,
      folder: parsed.folder,
      tags: parsed.tags,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to import URL";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
