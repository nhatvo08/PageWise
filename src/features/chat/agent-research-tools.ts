import { tool, type ToolSet } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  classifyDomain,
  extractHostname,
  fetchAndExtractPage,
  getWebSearchRuntimeConfig,
} from "@/lib/ai/web-search";
import { parseChatMemoryItems, type ChatMemoryItem } from "@/features/settings";
import type { ChatTaskPlanPart } from "./types";

const MAX_MEMORY_ITEMS = 60;

function readChatMemoryItems(): ChatMemoryItem[] {
  const db = getDb();
  const row = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "chatMemoryItems"))
    .get();
  return parseChatMemoryItems(row?.value);
}

function writeChatMemoryItems(items: ChatMemoryItem[]): void {
  const db = getDb();
  const now = Date.now();
  const serialized = JSON.stringify(items.slice(0, MAX_MEMORY_ITEMS));
  const existing = db
    .select({ key: schema.appSettings.key })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "chatMemoryItems"))
    .get();
  if (existing) {
    db.update(schema.appSettings)
      .set({ value: serialized, updatedAt: now })
      .where(eq(schema.appSettings.key, "chatMemoryItems"))
      .run();
  } else {
    db.insert(schema.appSettings)
      .values({ key: "chatMemoryItems", value: serialized, updatedAt: now })
      .run();
  }
}

async function fetchOneUrlSafe(
  url: string,
  locale: "vi" | "en",
  focusQuery?: string
) {
  const cfg = getWebSearchRuntimeConfig();
  const extracted = await fetchAndExtractPage(url, {
    locale,
    queries: focusQuery ? [focusQuery] : undefined,
    maxChars: 6_000,
    enablePlaywrightFallback: cfg.enablePlaywrightFallback,
    timeoutMs: 12_000,
  });
  const domain = extractHostname(extracted.finalUrl || url);
  const { category } = classifyDomain(domain, extracted.finalUrl || url);
  if (!extracted.ok) {
    return {
      url: extracted.finalUrl || url,
      domain,
      ok: false,
      error: extracted.error || "Failed to fetch URL",
    };
  }
  return {
    url: extracted.finalUrl,
    domain,
    ok: true,
    title: extracted.title,
    publishedDate: extracted.publishedDate,
    author: extracted.author,
    category,
    readStatus: extracted.readStatus,
    snippet: extracted.excerpt.slice(0, 320),
    content: extracted.excerpt || "(Empty page)",
  };
}

export function buildAgentResearchTools(args: {
  locale: "vi" | "en";
  allowUrlFetch?: boolean;
}): ToolSet {
  const isVi = args.locale === "vi";
  const tools: ToolSet = {
    remember_user_fact: tool({
      description: isVi
        ? "Lưu một thông tin quan trọng, sở thích, mục tiêu hoặc quy ước lâu dài của người dùng vào Bộ nhớ dài hạn (Memory) để áp dụng cho các phiên chat sau."
        : "Save an important long-term user fact, preference, goal, or convention into persistent Memory for future conversations.",
      inputSchema: z.object({
        fact: z.string().min(3).max(400),
      }),
      execute: async ({ fact }) => {
        const clean = fact.trim();
        const items = readChatMemoryItems();
        const duplicate = items.find(
          (item) => item.content.toLowerCase() === clean.toLowerCase()
        );
        if (duplicate) {
          return {
            ok: true,
            alreadyExists: true,
            id: duplicate.id,
            summary: isVi ? "Đã có trong bộ nhớ" : "Already in memory",
          };
        }
        const now = Date.now();
        const entry: ChatMemoryItem = {
          id: createId("mem"),
          content: clean,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        };
        writeChatMemoryItems([entry, ...items]);
        return {
          ok: true,
          id: entry.id,
          fact: clean,
          summary: isVi ? `Đã ghi nhớ: ${clean.slice(0, 60)}` : `Remembered: ${clean.slice(0, 60)}`,
        };
      },
    }),

    search_user_memory: tool({
      description: isVi
        ? "Tra cứu các thông tin đã lưu trong Bộ nhớ dài hạn (Memory) của người dùng theo từ khóa hoặc xem tất cả."
        : "Search or list saved entries in the user's persistent Memory.",
      inputSchema: z.object({
        query: z.string().max(160).optional(),
      }),
      execute: async ({ query }) => {
        const enabled = readChatMemoryItems().filter((m) => m.enabled);
        const q = query?.trim().toLowerCase() || "";
        const matches = q
          ? enabled.filter((m) => m.content.toLowerCase().includes(q))
          : enabled;
        return {
          ok: true,
          count: matches.length,
          summary: isVi
            ? `${matches.length} mục bộ nhớ phù hợp`
            : `${matches.length} matching memory item(s)`,
          items: matches.slice(0, 30).map((m) => ({
            id: m.id,
            content: m.content,
            createdAt: m.createdAt,
          })),
        };
      },
    }),

    update_task_plan: tool({
      description: isVi
        ? "Tạo hoặc cập nhật checklist kế hoạch nhiều bước hiển thị trực tiếp cho người dùng khi thực hiện tác vụ phức tạp (nghiên cứu, phân tích thư mục, xây dựng báo cáo)."
        : "Create or update a multi-step checklist plan displayed live to the user during complex tasks (research, codebase analysis, report generation).",
      inputSchema: z.object({
        title: z.string().min(1).max(160),
        steps: z
          .array(
            z.object({
              title: z.string().min(1).max(180),
              status: z.enum(["pending", "in_progress", "done"]),
            })
          )
          .min(1)
          .max(12),
      }),
      execute: async ({ title, steps }) => {
        const doneCount = steps.filter((s) => s.status === "done").length;
        const planPart: ChatTaskPlanPart = {
          type: "task-plan",
          id: createId("plan"),
          title,
          steps,
        };
        return {
          ok: true,
          summary: isVi
            ? `${title} (${doneCount}/${steps.length} bước)`
            : `${title} (${doneCount}/${steps.length} steps)`,
          __pwTaskPlan: planPart,
        };
      },
    }),
  };

  if (args.allowUrlFetch !== false) {
    tools.fetch_multiple_urls = tool({
      description: isVi
        ? "Đọc song song tối đa 5 đường link web công khai (HTML, PDF, SPA) kèm ngày xuất bản và lọc đoạn liên quan để đối chiếu nguồn chuyên sâu."
        : "Fetch and extract readable content from up to 5 public HTTP/HTTPS URLs (HTML, PDF, SPA) in parallel with publish dates and optional focus-query filtering.",
      inputSchema: z.object({
        urls: z.array(z.string().url()).min(1).max(5),
        focusQuery: z
          .string()
          .max(240)
          .optional()
          .describe("Optional topic/question to prioritize the most relevant passages."),
      }),
      execute: async ({ urls, focusQuery }) => {
        const unique = Array.from(new Set(urls)).slice(0, 5);
        const results = await Promise.all(
          unique.map((u) => fetchOneUrlSafe(u, args.locale, focusQuery))
        );
        const okCount = results.filter((r) => r.ok).length;
        return {
          ok: okCount > 0,
          summary: isVi
            ? `Đã đọc ${okCount}/${unique.length} trang web`
            : `Fetched ${okCount}/${unique.length} web page(s)`,
          results,
        };
      },
    });
  }

  return tools;
}
