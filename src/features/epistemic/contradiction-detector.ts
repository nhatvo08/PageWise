import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type {
  ContradictionMatch,
  EpistemicFinding,
  EpistemicMode,
} from "./schemas";

const STOPWORDS = new Set([
  "the", "and", "for", "that", "with", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "can", "will", "should", "would", "than",
  "into", "about", "when", "what", "why", "how", "more", "most", "very", "only",
  "cua", "cho", "voi", "nhung", "cac", "mot", "khi", "trong", "nhu", "the",
  "thi", "la", "va", "co", "duoc", "khong", "se", "da", "dang", "nay", "do",
  "tu", "den", "ve", "neu", "vi", "nen", "ma", "hay", "hoac",
]);

const NEGATION_RE =
  /\b(not|never|no|none|false|impossible|cannot|can't|won't|don't|doesn't|isn't|khong|chua|khong bao gio|sai|bac bo|khong the)\b/i;

const ANTONYM_PAIRS: Array<[RegExp, RegExp]> = [
  [/\b(always|luon|moi truong hop)\b/i, /\b(never|rarely|khong bao gio|hiem khi|tuy truong hop)\b/i],
  [/\b(faster|nhanh hon)\b/i, /\b(slower|cham hon)\b/i],
  [/\b(better|tot hon|hieu qua hon)\b/i, /\b(worse|kem hon|te hon)\b/i],
  [/\b(eventual|cuoi cung)\b/i, /\b(linearizab|strong consistency|manh|tuyen tinh)\b/i],
  [/\b(increase|tang)\b/i, /\b(decrease|reduce|giam)\b/i],
  [/\b(require|bat buoc|can thiet)\b/i, /\b(unnecessary|optional|khong can|tuy chon)\b/i],
];

function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function tokenizeContent(text: string): Set<string> {
  const folded = foldText(text);
  const parts = folded.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(parts);
}

function hasPolarityConflict(a: string, b: string): boolean {
  const fa = foldText(a);
  const fb = foldText(b);
  if (NEGATION_RE.test(fa) !== NEGATION_RE.test(fb)) return true;
  for (const [left, right] of ANTONYM_PAIRS) {
    if ((left.test(fa) && right.test(fb)) || (right.test(fa) && left.test(fb))) {
      return true;
    }
  }
  return false;
}

/**
 * Scans the user's active Personal Intellectual Memory (`knowledge_claims`)
 * deterministically (0 AI tokens, works 100% offline) to detect contradictions
 * or unresolved tensions with the new argument.
 */
export function detectMemoryContradictions(
  userArgument: string,
  opts?: { excludeClaimId?: string | null; locale?: "vi" | "en" }
): ContradictionMatch[] {
  const db = getDb();
  const locale = opts?.locale ?? "vi";
  const argTokens = tokenizeContent(userArgument);
  if (argTokens.size === 0) return [];

  const activeClaims = db
    .select()
    .from(schema.knowledgeClaims)
    .where(eq(schema.knowledgeClaims.status, "active"))
    .all();

  const matches: ContradictionMatch[] = [];

  for (const claim of activeClaims) {
    if (opts?.excludeClaimId && claim.id === opts.excludeClaimId) continue;
    const claimTokens = tokenizeContent(claim.statement);
    if (claimTokens.size === 0) continue;

    const shared: string[] = [];
    for (const tok of argTokens) {
      if (claimTokens.has(tok)) shared.push(tok);
    }
    if (shared.length < 2) continue;

    const overlapRatio = shared.length / Math.min(argTokens.size, claimTokens.size);
    const polarityConflict = hasPolarityConflict(userArgument, claim.statement);
    const stanceConflict = claim.stance === "rejected";

    if (!polarityConflict && !stanceConflict && overlapRatio < 0.45) continue;

    const tensionScore = Math.min(
      1,
      Number(
        (
          overlapRatio * 0.55 +
          (polarityConflict ? 0.38 : 0) +
          (stanceConflict ? 0.2 : 0)
        ).toFixed(2)
      )
    );
    if (tensionScore < 0.42) continue;

    const reason = polarityConflict
      ? locale === "en"
        ? `Polarity/antonym tension detected on shared concepts (${shared.slice(0, 4).join(", ")}). Clarify whether your stance changed or a boundary condition applies.`
        : `Phát hiện xung đột chiều lập luận / phủ định trên cùng chủ đề (${shared.slice(0, 4).join(", ")}). Hãy làm rõ bạn đang đổi quan điểm hay đây là điều kiện biên.`
      : locale === "en"
        ? `High overlap with a previously rejected or closely related claim (${shared.slice(0, 4).join(", ")}).`
        : `Trùng khớp cao với một quan điểm bạn từng bác bỏ hoặc ghi nhận trước đây (${shared.slice(0, 4).join(", ")}).`;

    matches.push({
      claimId: claim.id,
      claimStatement: claim.statement,
      claimStance: claim.stance,
      tensionScore,
      sharedTerms: shared.slice(0, 6),
      reason,
    });
  }

  return matches.sort((a, b) => b.tensionScore - a.tensionScore).slice(0, 6);
}

const FACT_RE = /\d+%|\b\d{4}\b|\[\[unit:|"[^"]+"|“[^”]+”|\b(data|study|measured|observed|dữ liệu|đo được|thí nghiệm|trích dẫn)\b/i;
const INFERENCE_RE = /\b(because|therefore|thus|implies|leads to|causes|so that|vì|do đó|suy ra|nên|dẫn đến|hệ quả)\b/i;
const SPECULATION_RE = /\b(always|never|obviously|clearly|everyone|probably|might|will definitely|luôn luôn|không bao giờ|chắc chắn|hiển nhiên|có lẽ|mọi người)\b/i;

export function analyzeArgumentDeterministically(opts: {
  mode: EpistemicMode;
  userArgument: string;
  contradictions: ContradictionMatch[];
  locale: "vi" | "en";
}): {
  facts: string[];
  inferences: string[];
  speculations: string[];
  knowledgeLimits: string[];
  findings: EpistemicFinding[];
  selfExplainPrompt: string;
} {
  const { mode, userArgument, contradictions, locale } = opts;
  const sentences = userArgument
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  const facts: string[] = [];
  const inferences: string[] = [];
  const speculations: string[] = [];

  for (const s of sentences) {
    if (SPECULATION_RE.test(s)) speculations.push(s);
    else if (INFERENCE_RE.test(s)) inferences.push(s);
    else if (FACT_RE.test(s)) facts.push(s);
    else inferences.push(s);
  }

  const knowledgeLimits: string[] = [];
  if (facts.length === 0) {
    knowledgeLimits.push(
      locale === "en"
        ? "No explicit empirical measurement, primary source, or citation anchors this argument yet."
        : "Lập luận chưa dẫn dữ kiện định lượng, nguồn gốc hoặc bằng chứng cụ thể nào."
    );
  }
  if (speculations.length > 0) {
    knowledgeLimits.push(
      locale === "en"
        ? "Contains strong universal or speculative qualifiers ('always', 'never', 'obviously') whose boundary conditions are unspecified."
        : "Chứa khẳng định tuyệt đối hoặc suy đoán ('luôn luôn', 'chắc chắn', 'hiển nhiên') chưa nêu rõ điều kiện biên."
    );
  }
  if (contradictions.length > 0) {
    knowledgeLimits.push(
      locale === "en"
        ? `Conflicts with ${contradictions.length} active claim(s) in your Personal Intellectual Memory — requires reconciliation.`
        : `Đang mâu thuẫn với ${contradictions.length} quan điểm cũ trong Bộ nhớ Trí tuệ Cá nhân — cần đối chiếu làm rõ.`
    );
  }

  const findings: EpistemicFinding[] = [];
  if (mode === "assumptions") {
    findings.push({
      title: locale === "en" ? "Hidden Premise Check" : "Kiểm tra giả định ngầm",
      detail:
        locale === "en"
          ? "Identify what unstated environmental, scale, or cost conditions must hold true for your conclusion to survive."
          : "Xác định điều kiện ngầm nào (quy mô, chi phí, ngữ cảnh) buộc phải đúng để kết luận của bạn không sụp đổ.",
      challengeQuestion:
        locale === "en"
          ? "Which single assumption, if falsified tomorrow, would force you to reverse this conclusion?"
          : "Giả định đơn lẻ nào nếu bị bác bỏ ngày mai sẽ buộc bạn phải đảo ngược kết luận này?",
    });
  } else if (mode === "steelman") {
    findings.push({
      title: locale === "en" ? "Steelman Counter-Position" : "Góc nhìn đối lập mạnh nhất (Steelman)",
      detail:
        locale === "en"
          ? "Construct the strongest rational argument a domain expert would make against your thesis, focusing on trade-offs you underweighted."
          : "Hãy đặt mình vào vị trí một chuyên gia phản biện sắc bén nhất: đánh đổi (trade-off) nào trong lập luận của bạn đang bị xem nhẹ?",
      challengeQuestion:
        locale === "en"
          ? "Under what realistic scenario does the opposing strategy strictly outperform yours?"
          : "Trong tình huống thực tế nào phương án đối lập hoàn toàn vượt trội phương án của bạn?",
    });
  } else if (mode === "contradictions") {
    findings.push({
      title:
        locale === "en"
          ? `Memory Contradiction Scan (${contradictions.length} found)`
          : `Quét mâu thuẫn Bộ nhớ Cá nhân (${contradictions.length} xung đột)`,
      detail:
        contradictions.length > 0
          ? contradictions.map((c) => `• "${c.claimStatement}" — ${c.reason}`).join(" ")
          : locale === "en"
            ? "No direct contradiction found against your active personal claims. Consider testing against an external counter-example."
            : "Chưa phát hiện mâu thuẫn trực tiếp với các quan điểm đang giữ. Hãy thử kiểm tra thêm với phản ví dụ bên ngoài.",
    });
  } else {
    findings.push({
      title: locale === "en" ? "Causal & Evidence Audit" : "Kiểm toán Nhân quả & Bằng chứng",
      detail:
        locale === "en"
          ? `Separated ${facts.length} grounded fact(s), ${inferences.length} inference step(s), and ${speculations.length} speculative claim(s). Verify whether each causal arrow has a falsifiable test.`
          : `Đã tách ${facts.length} dữ kiện, ${inferences.length} bước suy luận và ${speculations.length} suy đoán. Hãy kiểm tra xem mỗi mũi tên nhân quả có phép thử bác bỏ (falsifiable test) hay chưa.`,
      challengeQuestion:
        locale === "en"
          ? "What concrete observation would prove your current reasoning wrong?"
          : "Quan sát cụ thể nào sẽ chứng minh lập luận hiện tại của bạn là sai?",
    });
  }

  const selfExplainPrompt =
    locale === "en"
      ? "Before reading any AI answer: explain in 2 sentences the exact causal mechanism behind your claim and one boundary case where it fails."
      : "Trước khi xem gợi ý AI: hãy tự giải thích trong 2 câu cơ chế nhân quả cốt lõi của lập luận này và 1 trường hợp biên khiến nó không còn đúng.";

  return {
    facts,
    inferences,
    speculations,
    knowledgeLimits,
    findings,
    selfExplainPrompt,
  };
}
