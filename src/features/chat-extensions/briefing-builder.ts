import { and, desc, eq, lt, lte } from "drizzle-orm";
import { generateText } from "ai";
import { getDb, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import type { ScheduledWorkflowDTO } from "./scheduler-types";

export interface StudySnapshot {
  dueCards: number;
  leechCards: number;
  fragileConcepts: Array<{ title: string; masteryTier: string; unitLabel: string }>;
  inProgressDocs: Array<{ id: string; title: string; progress: number; currentUnit: number }>;
}

export function gatherStudySnapshot(nowMs: number): StudySnapshot {
  const db = getDb();
  const dueRows = db
    .select({ id: schema.flashcards.id, isLeech: schema.flashcards.isLeech })
    .from(schema.flashcards)
    .where(
      and(
        eq(schema.flashcards.isSuspended, 0),
        lte(schema.flashcards.dueAt, nowMs)
      )
    )
    .limit(500)
    .all();

  const fragileRows = db
    .select({
      title: schema.concepts.title,
      masteryTier: schema.concepts.masteryTier,
      unitLabel: schema.concepts.unitLabel,
    })
    .from(schema.concepts)
    .where(eq(schema.concepts.masteryTier, "fragile"))
    .limit(6)
    .all();

  const docRows = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      readingProgress: schema.documents.readingProgress,
      currentUnit: schema.documents.currentUnit,
    })
    .from(schema.documents)
    .where(lt(schema.documents.readingProgress, 95))
    .orderBy(desc(schema.documents.lastOpenedAt))
    .limit(5)
    .all();

  return {
    dueCards: dueRows.length,
    leechCards: dueRows.filter((r) => r.isLeech === 1).length,
    fragileConcepts: fragileRows,
    inProgressDocs: docRows.map((d) => ({
      id: d.id,
      title: d.title,
      progress: Math.round(d.readingProgress),
      currentUnit: d.currentUnit,
    })),
  };
}

export function renderFallbackBriefingMarkdown(
  wf: ScheduledWorkflowDTO,
  snap: StudySnapshot,
  dateLabel: string
): string {
  const isVi = wf.locale === "vi";
  const lines: string[] = [
    `## ${wf.name} — ${dateLabel}`,
    "",
    isVi ? "### 1. Ôn tập Flashcard (FSRS)" : "### 1. Spaced Repetition (FSRS)",
    isVi
      ? `- **${snap.dueCards}** thẻ đến hạn hôm nay (${snap.leechCards} thẻ hay quên cần ưu tiên).`
      : `- **${snap.dueCards}** flashcard(s) due today (${snap.leechCards} leech cards to prioritize).`,
    isVi
      ? "- [Mở phiên ôn tập Flashcard](/flashcards/review)"
      : "- [Start Flashcard Review](/flashcards/review)",
    "",
    isVi ? "### 2. Khái niệm cần củng cố" : "### 2. Concepts Needing Attention",
  ];

  if (snap.fragileConcepts.length > 0) {
    for (const c of snap.fragileConcepts) {
      lines.push(`- **${c.title}** (${c.unitLabel || c.masteryTier})`);
    }
  } else {
    lines.push(
      isVi
        ? "- Chưa ghi nhận khái niệm yếu nào — tuyệt vời!"
        : "- No fragile concepts flagged right now — great work!"
    );
  }

  lines.push("", isVi ? "### 3. Tài liệu đang đọc dở" : "### 3. Continue Reading");
  if (snap.inProgressDocs.length > 0) {
    for (const d of snap.inProgressDocs) {
      lines.push(
        `- [${d.title}](/reader/${d.id}) — ${d.progress}% (${isVi ? "Trang" : "Unit"} ${d.currentUnit})`
      );
    }
  } else {
    lines.push(
      isVi
        ? "- Thư viện hiện không có tài liệu đọc dở."
        : "- No unfinished documents in your library."
    );
  }

  if (wf.customPrompt.trim()) {
    lines.push(
      "",
      isVi ? "### Ghi chú quy trình" : "### Workflow Focus",
      wf.customPrompt.trim()
    );
  }

  return lines.join("\n");
}

export async function generateBriefingContent(
  wf: ScheduledWorkflowDTO,
  snap: StudySnapshot,
  dateLabel: string,
  skipAi: boolean
): Promise<{ userPrompt: string; assistantMarkdown: string; model?: string }> {
  const isVi = wf.locale === "vi";
  const fallback = renderFallbackBriefingMarkdown(wf, snap, dateLabel);
  const userPrompt =
    wf.customPrompt.trim() ||
    (isVi
      ? `Tạo bản tin học tập định kỳ "${wf.name}" ngày ${dateLabel}.`
      : `Generate scheduled study briefing "${wf.name}" for ${dateLabel}.`);

  if (skipAi) {
    return { userPrompt, assistantMarkdown: fallback };
  }

  try {
    const aiTask = resolveAiTaskRuntime("standaloneChat", {
      locale: wf.locale,
      explicitProviderId: wf.providerId || undefined,
    });
    if (!aiTask.config) {
      return { userPrompt, assistantMarkdown: fallback };
    }
    const model = createLanguageModelFromConfig(aiTask.config);
    const res = await generateText({
      maxRetries: 0,
      model,
      maxOutputTokens: 1200,
      system: isVi
        ? "Bạn là trợ lý học tập chủ động của PageWise. Hãy viết bản tin ôn tập ngắn gọn, rõ ràng, truyền động lực bằng tiếng Việt dựa đúng trên số liệu thực tế được cung cấp (không bịa số liệu). Giữ các đường dẫn Markdown sẵn có."
        : "You are PageWise's proactive study briefing assistant. Write a concise, motivating, actionable Markdown briefing strictly grounded in the provided snapshot (never fabricate stats). Preserve Markdown links.",
      prompt: `${userPrompt}\n\nSNAPSHOT:\n${fallback}`,
    });
    const text = res.text.trim();
    if (text.length >= 40) {
      return { userPrompt, assistantMarkdown: text, model: aiTask.config.model };
    }
  } catch {
    // Fall back cleanly to deterministic briefing so scheduled runs never lose data
  }

  return { userPrompt, assistantMarkdown: fallback };
}
