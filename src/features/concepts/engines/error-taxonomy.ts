import {
  isErrorTaxonomyCategory,
  type ErrorTaxonomyCategory,
  type LearnerMisconceptionRecord,
  type RecurringErrorPattern,
} from "@/core";

const CATEGORY_PATTERNS: Array<{
  category: ErrorTaxonomyCategory;
  regex: RegExp;
}> = [
  {
    category: "confusable_swap",
    regex: /confus|swap|mix(?:ed)? up|versus|vs\b|nhầm|lẫn lộn|phân biệt|khác với/i,
  },
  {
    category: "boundary_condition_miss",
    regex: /boundary|edge case|base case|corner case|overflow|zero|empty|null|điều kiện biên|ngoại lệ|trường hợp biên/i,
  },
  {
    category: "causal_reversal",
    regex: /caus|revers|inverse|correlation|converse|nhân quả|ngược chiều|đảo ngược|hệ quả/i,
  },
  {
    category: "overgeneralization",
    regex: /always|never|all cases|overgeneral|every case|luôn luôn|mọi trường hợp|khái quát quá mức/i,
  },
  {
    category: "formula_without_model",
    regex: /formula|memoriz|rote|plug|equation|công thức|thuộc lòng|máy móc|không hiểu bản chất/i,
  },
  {
    category: "prerequisite_gap",
    regex: /prerequisite|foundation|missing basic|prior knowledge|tiên quyết|mất gốc|thiếu nền/i,
  },
  {
    category: "premature_closure",
    regex: /jump to|assume|premature|without evidence|vội vàng|giả định ngầm|thiếu bằng chứng/i,
  },
];

/**
 * Classifies a misconception into a structured cognitive error taxonomy.
 * Respects explicit categories first, falling back to bilingual rule matching.
 */
export function classifyMisconceptionCategory(input: {
  explicitCategory?: string | null;
  patternSummary: string;
  learnerBelief?: string;
  correctModel?: string;
}): ErrorTaxonomyCategory {
  if (
    isErrorTaxonomyCategory(input.explicitCategory) &&
    input.explicitCategory !== "uncategorized"
  ) {
    return input.explicitCategory;
  }
  const combined = `${input.patternSummary} ${input.learnerBelief ?? ""} ${input.correctModel ?? ""}`;
  for (const rule of CATEGORY_PATTERNS) {
    if (rule.regex.test(combined)) {
      return rule.category;
    }
  }
  return "uncategorized";
}

export function aggregateRecurringErrors(
  misconceptions: LearnerMisconceptionRecord[]
): RecurringErrorPattern[] {
  const byCat = new Map<
    ErrorTaxonomyCategory,
    { total: number; conceptIds: Set<string>; samples: string[] }
  >();

  for (const m of misconceptions) {
    if (m.status === "resolved") continue;
    const cat = classifyMisconceptionCategory({
      explicitCategory: m.errorCategory,
      patternSummary: m.patternSummary,
    });
    let bucket = byCat.get(cat);
    if (!bucket) {
      bucket = { total: 0, conceptIds: new Set(), samples: [] };
      byCat.set(cat, bucket);
    }
    bucket.total += Math.max(1, m.occurrences);
    bucket.conceptIds.add(m.conceptId);
    if (bucket.samples.length < 3 && m.patternSummary.trim()) {
      bucket.samples.push(m.patternSummary.trim());
    }
  }

  return Array.from(byCat.entries())
    .map(([category, data]) => ({
      category,
      totalOccurrences: data.total,
      affectedConceptIds: Array.from(data.conceptIds),
      sampleSummaries: data.samples,
    }))
    .sort((a, b) => b.totalOccurrences - a.totalOccurrences);
}
