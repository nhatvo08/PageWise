/**
 * Declarative, client-safe Settings Registry & layered resolution contracts.
 *
 * Zero DB/fs/feature/lib imports allowed in src/core/.
 */

import { createRegistry } from "../registry";

export type SettingTier = "basic" | "advanced" | "expert";

export type SettingScope = "global" | "course" | "document";

export type SettingValueType = "boolean" | "number" | "string" | "enum" | "json";

export type SettingsCategoryId =
  | "ai"
  | "chat"
  | "quick-ai"
  | "learning"
  | "knowledge"
  | "appearance"
  | "governance"
  | "data"
  | "system"
  | "developer";

export interface SettingEnumOption {
  readonly value: string;
  readonly labelVi: string;
  readonly labelEn: string;
}

export interface SettingDefinition {
  /** Unique key matching the stored app_settings / override key. */
  readonly id: string;
  readonly category: SettingsCategoryId;
  readonly section: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly tier: SettingTier;
  readonly valueType: SettingValueType;
  readonly defaultValue: unknown;
  /** Which configuration layers can set/override this key. */
  readonly scopes: readonly SettingScope[];
  readonly keywords?: string;
  readonly enumOptions?: readonly SettingEnumOption[];
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unit?: string;
  readonly requiresReindex?: boolean;
  readonly secret?: boolean;
}

export interface SettingsSectionDescriptor {
  readonly id: string;
  readonly category: SettingsCategoryId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly order: number;
  readonly keywords?: string;
  readonly minTier?: SettingTier;
}

export interface SettingsCategoryDescriptor {
  readonly id: SettingsCategoryId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly order: number;
}

export const SETTINGS_CATEGORIES: readonly SettingsCategoryDescriptor[] = [
  {
    id: "ai",
    labelVi: "Mô hình AI",
    labelEn: "AI & Models",
    descVi: "Nhà cung cấp, model & phân vai tác vụ",
    descEn: "Providers, models & task routing",
    order: 10,
  },
  {
    id: "chat",
    labelVi: "Chat Studio",
    labelEn: "Chat Studio",
    descVi: "Hành vi, giao diện chat, quyền công cụ, quy tắc & lệnh /",
    descEn: "Behavior, chat UI, tool permissions, rules & slash commands",
    order: 20,
  },
  {
    id: "quick-ai",
    labelVi: "AI khi chọn văn bản",
    labelEn: "Quick AI",
    descVi: "Thẻ nổi khi chọn văn bản, hạn mức token & nút nhanh",
    descEn: "Selection floating card, token limits & quick actions",
    order: 30,
  },
  {
    id: "learning",
    labelVi: "Học tập & FSRS",
    labelEn: "Learning & FSRS",
    descVi: "Hồ sơ người học, mục tiêu ngày & Spaced Repetition",
    descEn: "Learner profile, daily goal & spaced repetition",
    order: 40,
  },
  {
    id: "knowledge",
    labelVi: "Tài liệu & ghi chú",
    labelEn: "Reading & Knowledge",
    descVi: "RAG, Reader, Notes/Vault, Courses & Studio",
    descEn: "RAG, Reader, Notes/Vault, Courses & Studio",
    order: 50,
  },
  {
    id: "appearance",
    labelVi: "Giao diện & Phím tắt",
    labelEn: "Appearance & Input",
    descVi: "Theme, ngôn ngữ, kiểu chữ & phím tắt",
    descEn: "Theme, language, typography & shortcuts",
    order: 60,
  },
  {
    id: "governance",
    labelVi: "Quản trị & Bảo mật",
    labelEn: "Governance & Security",
    descVi: "Ngân sách AI, Air-Gap, chính sách mạng, khóa quyền & Agent",
    descEn: "AI budgets, Air-Gap, network policy, master locks & agents",
    order: 65,
  },
  {
    id: "data",
    labelVi: "Dữ liệu & cấu hình",
    labelEn: "Data & Profiles",
    descVi: "Bộ cấu hình mẫu, JSON Editor & xuất/nhập",
    descEn: "Profiles, raw JSON editor & export/import",
    order: 70,
  },
  {
    id: "system",
    labelVi: "Hệ thống & Kiểm toán",
    labelEn: "System Engine & Audit",
    descVi: "SQLite, chỉ mục FTS5/Vector, dọn tệp, sức khỏe & lịch sử Rollback",
    descEn: "SQLite engine, FTS5/Vector indexes, storage cleanup, health & rollback",
    order: 75,
  },
  {
    id: "developer",
    labelVi: "Chẩn đoán",
    labelEn: "Developer & Diagnostics",
    descVi: "Nhật ký AI, feature flags & kiểm tra chỉ mục",
    descEn: "AI request logs, feature flags & index diagnostics",
    order: 80,
  },
];

export const settingsRegistry = createRegistry<SettingDefinition>("settings", {
  allowOverride: true,
});

export const settingsSectionRegistry =
  createRegistry<SettingsSectionDescriptor>("settings-sections", {
    allowOverride: true,
  });

const TIER_RANK: Record<SettingTier, number> = {
  basic: 1,
  advanced: 2,
  expert: 3,
};

export function tierMatchesFilter(
  itemTier: SettingTier,
  filter: SettingTier | "all"
): boolean {
  if (filter === "all") return true;
  if (filter === "basic") return itemTier === "basic";
  if (filter === "advanced") return TIER_RANK[itemTier] <= TIER_RANK.advanced;
  return true;
}

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

export function fuzzyMatchesQuery(haystack: string, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const target = normalizeSearchText(haystack);
  if (target.includes(q)) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((token) => target.includes(token));
}

export function searchSettingsDefinitions(
  query: string,
  options?: {
    tier?: SettingTier | "all";
    category?: SettingsCategoryId;
    section?: string;
    onlyModifiedFrom?: Record<string, unknown>;
  }
): readonly SettingDefinition[] {
  const tier = options?.tier ?? "all";
  return settingsRegistry.filter((def) => {
    if (options?.category && def.category !== options.category) return false;
    if (options?.section && def.section !== options.section) return false;
    if (!tierMatchesFilter(def.tier, tier)) return false;
    if (
      options?.onlyModifiedFrom &&
      !isSettingModified(def, options.onlyModifiedFrom[def.id])
    ) {
      return false;
    }
    if (!query.trim()) return true;
    const section = settingsSectionRegistry.get(def.section);
    const text = [
      section?.labelVi, section?.labelEn,
      ...(def.enumOptions ?? []).flatMap(o => [o.labelVi, o.labelEn]),
      def.id,
      def.labelVi,
      def.labelEn,
      def.descVi,
      def.descEn,
      def.section,
      def.category,
      def.keywords ?? "",
    ].join(" ");
    return fuzzyMatchesQuery(text, query);
  });
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function isSettingModified(
  def: SettingDefinition,
  currentValue: unknown
): boolean {
  if (currentValue === undefined) return false;
  if (def.valueType === "boolean") {
    const normCurrent =
      typeof currentValue === "boolean"
        ? currentValue
        : currentValue !== "false" && currentValue !== "0" && currentValue !== "";
    return normCurrent !== Boolean(def.defaultValue);
  }
  if (def.valueType === "number") {
    const numCurrent = Number(currentValue);
    const numDefault = Number(def.defaultValue);
    if (!Number.isFinite(numCurrent)) return false;
    return numCurrent !== numDefault;
  }
  if (def.valueType === "json") {
    const parse = (v: unknown): unknown => {
      if (typeof v !== "string") return v;
      try {
        return JSON.parse(v);
      } catch {
        return v;
      }
    };
    return stableStringify(parse(currentValue)) !== stableStringify(parse(def.defaultValue));
  }
  return String(currentValue) !== String(def.defaultValue ?? "");
}

export type ResolvedSettingSource = "default" | "global" | "course" | "document";

export interface ResolvedSetting<T = unknown> {
  readonly key: string;
  readonly value: T;
  readonly source: ResolvedSettingSource;
}

export function resolveLayeredValue<T = unknown>(
  key: string,
  layers: {
    defaultValue: T;
    global?: T | undefined;
    course?: T | undefined;
    document?: T | undefined;
  }
): ResolvedSetting<T> {
  if (layers.document !== undefined) {
    return { key, value: layers.document, source: "document" };
  }
  if (layers.course !== undefined) {
    return { key, value: layers.course, source: "course" };
  }
  if (layers.global !== undefined) {
    return { key, value: layers.global, source: "global" };
  }
  return { key, value: layers.defaultValue, source: "default" };
}
