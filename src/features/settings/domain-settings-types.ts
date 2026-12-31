/**
 * Client-safe types, defaults & clamping parsers for Phase 3 deep domain settings:
 * RAG/Ingestion/OCR, FSRS Advanced/Mastery/Quiz, and Reader/Notes/Vault/Courses.
 */

export type OcrLanguageMode = "auto" | "vi" | "en" | "vi+en";
export type FsrsLeechAction = "flag" | "suspend" | "tag";
export type QuizDifficultyDefault = "easy" | "medium" | "hard" | "mixed";
export type HighlightColorDefault = "yellow" | "green" | "blue" | "pink" | "purple";
export type AudioLengthDefault = "short" | "standard" | "deep";

export interface RagSettings {
  rrfK: number;
  vectorWeight: number;
  ftsWeight: number;
  retrievalLimit: number;
  crossDocLimit: number;
  maxPerDocument: number;
  enableRerank: boolean;
  enableQueryRewrite: boolean;
  expandNeighbors: boolean;
  chunkSizeChars: number;
  chunkOverlapChars: number;
  autoEmbedOnUpload: boolean;
  ocrLanguage: OcrLanguageMode;
  ocrAutoFallback: boolean;
}

export const DEFAULT_RAG_SETTINGS: RagSettings = {
  rrfK: 60,
  vectorWeight: 1.15,
  ftsWeight: 1.0,
  retrievalLimit: 6,
  crossDocLimit: 8,
  maxPerDocument: 4,
  enableRerank: true,
  enableQueryRewrite: true,
  expandNeighbors: true,
  chunkSizeChars: 1400,
  chunkOverlapChars: 200,
  autoEmbedOnUpload: true,
  ocrLanguage: "auto",
  ocrAutoFallback: true,
};

export interface FsrsAdvancedSettings {
  requestRetention: number;
  maximumInterval: number;
  enableFuzz: boolean;
  enableShortTerm: boolean;
  leechAction: FsrsLeechAction;
  customWeights: string;
  quizDecayGraceDays: number;
  quizDecayRatePerDay: number;
  quizDecayFloor: number;
  studyPlanMaxSteps: number;
  studyPlanMinutesPerCard: number;
  quizDefaultCount: number;
  quizDefaultDifficulty: QuizDifficultyDefault;
}

export const DEFAULT_FSRS_ADVANCED_SETTINGS: FsrsAdvancedSettings = {
  requestRetention: 0.9,
  maximumInterval: 36500,
  enableFuzz: true,
  enableShortTerm: true,
  leechAction: "flag",
  customWeights: "",
  quizDecayGraceDays: 14,
  quizDecayRatePerDay: 0.008,
  quizDecayFloor: 0.72,
  studyPlanMaxSteps: 4,
  studyPlanMinutesPerCard: 0.7,
  quizDefaultCount: 6,
  quizDefaultDifficulty: "mixed",
};

export type VaultAttachmentDefaultView = "compact" | "expanded";
export type VaultSyncMode = "two_way" | "push_only" | "pull_only";

export interface KnowledgeWorkspaceSettings {
  readerDefaultHighlightColor: HighlightColorDefault;
  readerAutoSaveScroll: boolean;
  readerShowPageNumbers: boolean;
  readerDefaultSplitRatio: number;
  vaultAutoSyncOnSave: boolean;
  vaultDailyNoteFormat: string;
  vaultWikiLinkPreview: boolean;
  vaultTrashRetentionDays: number;
  vaultAttachmentDefaultView: VaultAttachmentDefaultView;
  vaultSyncAutoEnabled: boolean;
  vaultSyncMode: VaultSyncMode;
  vaultSyncIncludeAttachments: boolean;
  vaultSyncIncludeCanvases: boolean;
  vaultSyncIntervalSec: number;
  graphShowOrphans: boolean;
  graphChargeStrength: number;
  courseDefaultAudioRate: number;
  courseDefaultAudioLength: AudioLengthDefault;
  courseExamDefaultMinutes: number;
  courseExamStrictGrading: boolean;
}

export const DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS: KnowledgeWorkspaceSettings = {
  readerDefaultHighlightColor: "yellow",
  readerAutoSaveScroll: true,
  readerShowPageNumbers: true,
  readerDefaultSplitRatio: 58,
  vaultAutoSyncOnSave: false,
  vaultDailyNoteFormat: "YYYY-MM-DD",
  vaultWikiLinkPreview: true,
  vaultTrashRetentionDays: 30,
  vaultAttachmentDefaultView: "compact",
  vaultSyncAutoEnabled: false,
  vaultSyncMode: "two_way",
  vaultSyncIncludeAttachments: true,
  vaultSyncIncludeCanvases: true,
  vaultSyncIntervalSec: 30,
  graphShowOrphans: true,
  graphChargeStrength: -180,
  courseDefaultAudioRate: 1.0,
  courseDefaultAudioLength: "standard",
  courseExamDefaultMinutes: 30,
  courseExamStrictGrading: false,
};

function clampNum(raw: unknown, min: number, max: number, fallback: number, round?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  if (round === undefined) return clamped;
  const f = Math.pow(10, round);
  return Math.round(clamped * f) / f;
}

export function parseRagSettings(raw: string | undefined): RagSettings {
  if (!raw || !raw.trim()) return { ...DEFAULT_RAG_SETTINGS };
  try {
    const p = JSON.parse(raw) as Partial<RagSettings>;
    const ocrLanguage: OcrLanguageMode =
      p.ocrLanguage === "vi" || p.ocrLanguage === "en" || p.ocrLanguage === "vi+en"
        ? p.ocrLanguage
        : "auto";
    return {
      rrfK: Math.trunc(clampNum(p.rrfK, 10, 200, DEFAULT_RAG_SETTINGS.rrfK)),
      vectorWeight: clampNum(p.vectorWeight, 0.1, 5, DEFAULT_RAG_SETTINGS.vectorWeight, 2),
      ftsWeight: clampNum(p.ftsWeight, 0.1, 5, DEFAULT_RAG_SETTINGS.ftsWeight, 2),
      retrievalLimit: Math.trunc(clampNum(p.retrievalLimit, 2, 20, DEFAULT_RAG_SETTINGS.retrievalLimit)),
      crossDocLimit: Math.trunc(clampNum(p.crossDocLimit, 2, 24, DEFAULT_RAG_SETTINGS.crossDocLimit)),
      maxPerDocument: Math.trunc(clampNum(p.maxPerDocument, 1, 12, DEFAULT_RAG_SETTINGS.maxPerDocument)),
      enableRerank: p.enableRerank !== false,
      enableQueryRewrite: p.enableQueryRewrite !== false,
      expandNeighbors: p.expandNeighbors !== false,
      chunkSizeChars: Math.trunc(clampNum(p.chunkSizeChars, 400, 4000, DEFAULT_RAG_SETTINGS.chunkSizeChars)),
      chunkOverlapChars: Math.min(
        Math.floor(clampNum(p.chunkSizeChars, 400, 4000, DEFAULT_RAG_SETTINGS.chunkSizeChars) / 2),
        Math.trunc(clampNum(p.chunkOverlapChars, 0, 1000, DEFAULT_RAG_SETTINGS.chunkOverlapChars))
      ),
      autoEmbedOnUpload: p.autoEmbedOnUpload !== false,
      ocrLanguage,
      ocrAutoFallback: p.ocrAutoFallback !== false,
    };
  } catch {
    return { ...DEFAULT_RAG_SETTINGS };
  }
}

export function parseFsrsAdvancedSettings(raw: string | undefined): FsrsAdvancedSettings {
  if (!raw || !raw.trim()) return { ...DEFAULT_FSRS_ADVANCED_SETTINGS };
  try {
    const p = JSON.parse(raw) as Partial<FsrsAdvancedSettings>;
    const leechAction: FsrsLeechAction =
      p.leechAction === "suspend" || p.leechAction === "tag" ? p.leechAction : "flag";
    const quizDefaultDifficulty: QuizDifficultyDefault =
      p.quizDefaultDifficulty === "easy" ||
      p.quizDefaultDifficulty === "medium" ||
      p.quizDefaultDifficulty === "hard"
        ? p.quizDefaultDifficulty
        : "mixed";
    return {
      requestRetention: clampNum(p.requestRetention, 0.7, 0.99, DEFAULT_FSRS_ADVANCED_SETTINGS.requestRetention, 2),
      maximumInterval: Math.trunc(clampNum(p.maximumInterval, 30, 36500, DEFAULT_FSRS_ADVANCED_SETTINGS.maximumInterval)),
      enableFuzz: p.enableFuzz !== false,
      enableShortTerm: p.enableShortTerm !== false,
      leechAction,
      customWeights: typeof p.customWeights === "string" ? p.customWeights.trim().slice(0, 600) : "",
      quizDecayGraceDays: Math.trunc(clampNum(p.quizDecayGraceDays, 0, 90, DEFAULT_FSRS_ADVANCED_SETTINGS.quizDecayGraceDays)),
      quizDecayRatePerDay: clampNum(p.quizDecayRatePerDay, 0, 0.05, DEFAULT_FSRS_ADVANCED_SETTINGS.quizDecayRatePerDay, 4),
      quizDecayFloor: clampNum(p.quizDecayFloor, 0.1, 1, DEFAULT_FSRS_ADVANCED_SETTINGS.quizDecayFloor, 2),
      studyPlanMaxSteps: Math.trunc(clampNum(p.studyPlanMaxSteps, 1, 8, DEFAULT_FSRS_ADVANCED_SETTINGS.studyPlanMaxSteps)),
      studyPlanMinutesPerCard: clampNum(p.studyPlanMinutesPerCard, 0.2, 3, DEFAULT_FSRS_ADVANCED_SETTINGS.studyPlanMinutesPerCard, 2),
      quizDefaultCount: Math.trunc(clampNum(p.quizDefaultCount, 3, 12, DEFAULT_FSRS_ADVANCED_SETTINGS.quizDefaultCount)),
      quizDefaultDifficulty,
    };
  } catch {
    return { ...DEFAULT_FSRS_ADVANCED_SETTINGS };
  }
}

export function parseKnowledgeWorkspaceSettings(
  raw: string | undefined
): KnowledgeWorkspaceSettings {
  if (!raw || !raw.trim()) return { ...DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS };
  try {
    const p = JSON.parse(raw) as Partial<KnowledgeWorkspaceSettings>;
    const readerDefaultHighlightColor: HighlightColorDefault =
      p.readerDefaultHighlightColor === "green" ||
      p.readerDefaultHighlightColor === "blue" ||
      p.readerDefaultHighlightColor === "pink" ||
      p.readerDefaultHighlightColor === "purple"
        ? p.readerDefaultHighlightColor
        : "yellow";
    const courseDefaultAudioLength: AudioLengthDefault =
      p.courseDefaultAudioLength === "short" || p.courseDefaultAudioLength === "deep"
        ? p.courseDefaultAudioLength
        : "standard";
    const vaultAttachmentDefaultView: VaultAttachmentDefaultView =
      p.vaultAttachmentDefaultView === "expanded" ? "expanded" : "compact";
    const vaultSyncMode: VaultSyncMode =
      p.vaultSyncMode === "push_only" || p.vaultSyncMode === "pull_only"
        ? p.vaultSyncMode
        : "two_way";
    const rawRetention = Number(p.vaultTrashRetentionDays);
    const vaultTrashRetentionDays =
      rawRetention === 0 || rawRetention === 7 || rawRetention === 30 || rawRetention === 90
        ? rawRetention
        : DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.vaultTrashRetentionDays;
    return {
      readerDefaultHighlightColor,
      readerAutoSaveScroll: p.readerAutoSaveScroll !== false,
      readerShowPageNumbers: p.readerShowPageNumbers !== false,
      readerDefaultSplitRatio: Math.trunc(clampNum(p.readerDefaultSplitRatio, 35, 80, DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.readerDefaultSplitRatio)),
      vaultAutoSyncOnSave: p.vaultAutoSyncOnSave === true,
      vaultDailyNoteFormat:
        typeof p.vaultDailyNoteFormat === "string" && p.vaultDailyNoteFormat.trim()
          ? p.vaultDailyNoteFormat.trim().slice(0, 32)
          : DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.vaultDailyNoteFormat,
      vaultWikiLinkPreview: p.vaultWikiLinkPreview !== false,
      vaultTrashRetentionDays,
      vaultAttachmentDefaultView,
      vaultSyncAutoEnabled: p.vaultSyncAutoEnabled === true,
      vaultSyncMode,
      vaultSyncIncludeAttachments: p.vaultSyncIncludeAttachments !== false,
      vaultSyncIncludeCanvases: p.vaultSyncIncludeCanvases !== false,
      vaultSyncIntervalSec: Math.trunc(clampNum(p.vaultSyncIntervalSec, 10, 600, DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.vaultSyncIntervalSec)),
      graphShowOrphans: p.graphShowOrphans !== false,
      graphChargeStrength: Math.trunc(clampNum(p.graphChargeStrength, -600, -40, DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.graphChargeStrength)),
      courseDefaultAudioRate: clampNum(p.courseDefaultAudioRate, 0.75, 2, DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.courseDefaultAudioRate, 2),
      courseDefaultAudioLength,
      courseExamDefaultMinutes: Math.trunc(clampNum(p.courseExamDefaultMinutes, 5, 180, DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS.courseExamDefaultMinutes)),
      courseExamStrictGrading: p.courseExamStrictGrading === true,
    };
  } catch {
    return { ...DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS };
  }
}
