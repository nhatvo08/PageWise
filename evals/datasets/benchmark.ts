import type { EvalTier } from "../core";

export type Split = "development" | "validation" | "holdout" | "regression";
export interface GoldenCase {
  id: string;
  split: Split;
  language: "vi" | "en";
  difficulty: "easy" | "medium" | "hard";
  category: "vi" | "en" | "cross" | "negative" | "multi";
  question: string;
  expectedAnswer: string;
  requiredConcepts: string[];
  expectedSources: string[];
  forbiddenClaims: string[];
  requiresCitation: boolean;
  answerable: boolean;
}

// Keep all questions about one experiment in one partition. Original bilingual
// handbook and incident fixtures are the permanent regression set.
export function partition(id: number): Split {
  return id % 10 < 2 ? "development" : id % 10 < 8 ? "validation" : "holdout";
}

export function included(split: Split, tier: EvalTier) {
  return split === "regression" || split === "development" ||
    (split === "validation" && tier !== "quick" && tier !== "standard") ||
    (split === "holdout" && tier === "release");
}

export const subjects = [
  ["động năng", "kinetic energy", "J"], ["công suất", "power", "W"],
  ["áp suất", "pressure", "Pa"], ["điện áp", "voltage", "V"],
  ["tần số", "frequency", "Hz"], ["điện trở", "resistance", "Ohm"],
  ["dung lượng", "capacity", "MB"], ["độ trễ", "latency", "ms"],
  ["khoảng cách", "distance", "km"], ["khối lượng", "mass", "kg"],
];
const fields = [["trung bình", "mean"], ["thấp nhất", "minimum"], ["cao nhất", "maximum"],
  ["trung vị", "median"], ["biên độ", "range"]];

export function experiment(index: number) {
  const [vi, en, unit] = subjects[Math.floor(index / 10)];
  const lab = "Lab" + (100 + index % 10);
  const samples = Array.from({ length: 5 }, (_, j) => 3 * index + 5 + j * (index % 7 + 1));
  const expected = [samples.reduce((s, x) => s + x) / 5, samples[0], samples[4], samples[2], samples[4] - samples[0]];
  const sources = samples.map((value, j) => ({
    id: "exp" + index + "-" + j,
    body: lab + " " + en + " measurement " + (j + 1) + " = " + value + " " + unit + ".",
  }));
  const questions: GoldenCase[] = [];
  function add(category: GoldenCase["category"], field: number, language: "vi" | "en") {
    const negative = category === "negative";
    const term = negative ? (language === "vi" ? "nhiệt độ" : "temperature") : language === "vi" ? vi : en;
    const question = language === "vi" ?
      `Tính ${fields[field][0]} của ${term} tại ${lab}.` :
      `What is the ${fields[field][1]} ${term} at ${lab}?`;
    questions.push({
      id: [category, index, field, language].join("-"), split: partition(index), language, category,
      difficulty: negative || category === "multi" ? "hard" : category === "cross" ? "medium" : "easy",
      question: negative ? question.replace(lab, lab + "-" + index) : question,
      expectedAnswer: negative ? "INSUFFICIENT" : expected[field] + " " + unit,
      requiredConcepts: [term, lab], expectedSources: negative ? [] : sources.map(s => s.id),
      forbiddenClaims: negative ? [unit] : [(expected[field] + 1) + " " + unit],
      requiresCitation: !negative, answerable: !negative,
    });
  }
  for (const lang of ["vi", "en"] as const) {
    for (let j = 0; j < 5; j++) add(lang, j, lang);
    add("negative", 0, lang);
    add("multi", 4, lang);
  }
  add("cross", 0, "vi");
  add("cross", 3, "vi");
  for (const q of questions) {
    if (q.category === "cross") q.question = q.question.replace("Tính", "Cho biết giá trị");
    if (q.category === "multi") q.question = q.question.replace("Tính", "Tổng hợp 5 nguồn để tính").replace("What is", "Combine five readings to find");
  }
  return { sources, questions };
}

export function goldenCorpus(tier: EvalTier) {
  return Array.from({ length: 100 }, (_, i) => i)
    .filter(i => included(partition(i), tier)).map(experiment);
}
