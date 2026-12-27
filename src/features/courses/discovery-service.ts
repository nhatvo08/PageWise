import { resolveAiTaskRuntime } from "@/features/settings/server";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import { parseHTML } from "linkedom";
import { XMLParser } from "fast-xml-parser";
import { ApiError } from "@/shared/api/route-handler";
import { z } from "zod";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { isOfficialProviderBaseUrl } from "@/lib/ai/provider-endpoint-security";
import { importLibraryUrl, importUrlSchema } from "@/features/library/server";
import { attachDocumentToCourse } from "./source-service";
import { getCourseDetail } from "./course-query";

export const discoveryInput = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("search"),
    query: z.string().trim().min(1).max(350),
    channel: z.enum(["all", "academic", "wiki", "youtube", "web"]).default("all"),
  }),
  z.object({
    action: z.literal("import"),
    urls: z
      .array(z.url({ protocol: /^https?$/ }))
      .min(1)
      .max(12),
    locale: z.enum(["vi", "en"]).default("vi"),
  }),
]);
export interface Candidate {
  title: string;
  source: string;
  url: string;
  summary: string;
  type: string;
}
async function read(url: string) {
  const { response } = await fetchExternalFollowingSafeRedirects(url, {
    signal: AbortSignal.timeout(9500),
    maxResponseBytes: 2500000,
    headers: { "User-Agent": "PageWise/2.0 (educational notebook)" },
  });
  if (!response.ok) throw Error(String(response.status));
  return response.text();
}
function candidate(source: string, title: string, url: string, summary = "", type = "web"): Candidate {
  return { source, title: title?.trim().slice(0, 300), url, summary: summary?.trim().slice(0, 650), type };
}
async function wiki(q: string, lang: string) {
  const base = "https://" + lang + ".wikipedia.org";
  const result = JSON.parse(await read(base + "/w/api.php?action=query&list=search&srlimit=5&format=json&srsearch=" + q));
  return result.query.search.map((s: { title: string; pageid: number; snippet: string }) =>
    candidate(
      "Wikipedia · " + lang,
      s.title,
      base + "/?curid=" + s.pageid,
      parseHTML("<body>" + s.snippet + "</body>").document.querySelector("body")?.textContent || "",
    ),
  ) as Candidate[];
}
async function arxiv(q: string) {
  const xml = await read("https://export.arxiv.org/api/query?search_query=all:" + q + "&max_results=6");
  const { feed } = new XMLParser({ processEntities: false, parseTagValue: false }).parse(xml);
  return [feed.entry || []]
    .flat()
    .map((s) => candidate("arXiv", s.title, "https://arxiv.org/pdf/" + s.id.split("/abs/").pop(), s.summary, "pdf"));
}
async function alex(q: string) {
  const data = JSON.parse(await read("https://api.openalex.org/works?per-page=6&search=" + q));
  return data.results.map(
    (s: {
      title: string;
      id: string;
      doi: string;
      open_access?: { oa_url: string };
      abstract_inverted_index?: Record<string, number[]>;
    }) => {
      const words: string[] = [];
      for (const [word, places] of Object.entries(s.abstract_inverted_index || {}))
        for (const pos of places) if (pos >= 0 && pos < 180) words[pos] = word;
      return candidate("OpenAlex", s.title, s.open_access?.oa_url || s.doi || s.id, words.join(" "), "paper");
    },
  ) as Candidate[];
}
async function publicSearch(q: string, video = false) {
  const html = await read("https://html.duckduckgo.com/html/?q=" + (video ? "site%3Ayoutube.com%2Fwatch%20" : "") + q);
  const { document } = parseHTML(html);
  return Array.from(document.querySelectorAll(".result"))
    .flatMap((row) => {
      const a = row.querySelector(".result__a");
      if (!a) return [];
      const link = new URL(a.getAttribute("href") || "", "https://duckduckgo.com");
      const url = link.searchParams.get("uddg") || link.href;
      if (video && !/^https:\/\/(www\.)?youtube\.com\/watch\?/.test(url)) return [];
      return candidate(
        video ? "YouTube" : "DuckDuckGo",
        a.textContent || "",
        url,
        row.querySelector(".result__snippet")?.textContent || "",
        video ? "video" : "web",
      );
    })
    .slice(0, 7);
}
async function youtube(q: string) {
  try {
    const html = await read("https://www.youtube.com/results?search_query=" + q);
    const results: Candidate[] = [];
    for (const block of html.split('"videoRenderer":').slice(1)) {
      const id = block.match(/"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/)?.[1];
      const title = block.match(/"title"\s*:\s*\{"runs":\[\{"text":("(?:[^"\\]|\\.)*")/)?.[1];
      if (id && title) results.push(candidate("YouTube", JSON.parse(title), "https://www.youtube.com/watch?v=" + id, "", "video"));
      if (results.length >= 7) break;
    }
    if (results.length) return results;
  } catch {
    /* Use indexed search if public video search is unavailable. */
  }
  return publicSearch(q, true);
}
async function grounded(query: string) {
  const aiTask = resolveAiTaskRuntime("courseOverview");
  const cfg = aiTask.config;
  if (
    cfg?.providerType === "google" &&
    isOfficialProviderBaseUrl("google", cfg.baseUrl)
  ) {
    try {
      const { sources } = await generateText({
        maxRetries: 0,
        model: createLanguageModelFromConfig(cfg),
        tools: { google_search: google.tools.googleSearch({}) },
        prompt: "Find reliable educational references on " + query,
        abortSignal: AbortSignal.timeout(12000),
      });
      const hits = sources.flatMap((s) => (s.sourceType === "url" ? [candidate("Gemini", s.title || s.url, s.url)] : []));
      if (hits.length) return hits;
    } catch {
      /* Public fallback */
    }
  }
  return publicSearch(encodeURIComponent(query));
}
export async function discoverSources(query: string, channel = "all") {
  const q = encodeURIComponent(query);
  const tasks: [string, string, () => Promise<Candidate[]>][] = [
    ["wiki", "Wikipedia VI", () => wiki(q, "vi")],
    ["wiki", "Wikipedia EN", () => wiki(q, "en")],
    ["academic", "arXiv", () => arxiv(q)],
    ["academic", "OpenAlex", () => alex(q)],
    ["youtube", "YouTube", () => youtube(q)],
    ["web", "Web", () => grounded(query)],
  ];
  const failed: string[] = [];
  const batches = await Promise.all(
    tasks
      .filter(([key]) => channel === "all" || channel === key)
      .map(async ([, name, fn]) => {
        try {
          return await fn();
        } catch {
          failed.push(name);
          return [];
        }
      }),
  );
  const valid = batches.flat().filter((v) => v.title && /^https?:\/\//i.test(v.url));
  return { items: [...new Map(valid.map((v) => [v.url, v])).values()], failed };
}
export async function runDiscovery(id: string, input: z.infer<typeof discoveryInput>, signal?: AbortSignal) {
  getCourseDetail(id);
  if (input.action === "search") return discoverSources(input.query, input.channel);
  const results = [];
  for (const url of input.urls) {
    try {
      const doc = await importLibraryUrl(importUrlSchema.parse({ url, renderMode: "static" }), input.locale, signal);
      attachDocumentToCourse(id, doc.id, "reference");
      results.push({ url, id: doc.id });
    } catch (err) {
      results.push({ url, error: err instanceof ApiError ? err.message : "Import failed" });
    }
  }
  return { results };
}
