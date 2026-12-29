import { sovereigntyExporterRegistry } from "@/core";

/**
 * Generates a self-describing, human-readable SCHEMA.md file embedded in every
 * PageWise Open Knowledge Bundle (`pwkb-v1`) so the user's knowledge remains
 * readable and migratable 20+ years from now even if PageWise no longer exists.
 */
export function buildPwkbSchemaMarkdown(opts: {
  appVersion: string;
  exportedAt: string;
}): string {
  const extensions = [...sovereigntyExporterRegistry.list()].sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100)
  );

  const extensionLines =
    extensions.length > 0
      ? extensions
          .map((ext) => `- \`extensions/${ext.id}/\` — ${ext.description}`)
          .join("\n")
      : "- *(No additional extension sections registered in this export)*";

  return `# PageWise Open Knowledge Bundle (\`pwkb-v1\`)

> **20-Year Knowledge Sovereignty Guarantee**  
> If PageWise ever ceases to exist, everything in this folder remains open, plain-text or standard-format, self-describing, and verifiable with standard tools (any text editor, Markdown reader, JSON parser, or \`sha256sum\`).

- **Format Version:** \`pwkb-v1\`
- **Exported By:** PageWise v${opts.appVersion}
- **Exported At (UTC):** ${opts.exportedAt}

---

## Directory Layout

| Path | Standard Format | Contents |
| --- | --- | --- |
| \`manifest.json\` | JSON | Format version, item counts, per-file SHA-256 checksums, and overall \`bundleChecksumSha256\`. |
| \`SCHEMA.md\` | Markdown | This self-describing specification. |
| \`documents/index.json\` | JSON | Document metadata (title, author, \`sourceUrl\`, \`tocJson\`, \`privacyMode\`, \`provenanceJson\`). |
| \`documents/files/*\` | Original Binary/Text | Unmodified source documents (PDF, EPUB, DOCX, MD, Audio, Video, etc.). |
| \`notes/folders.json\` | JSON | Folder hierarchy for your notes vault. |
| \`notes/**/*.md\` | Markdown + YAML Frontmatter | Obsidian-compatible Markdown notes with \`pw_id\`, \`provenance\`, \`privacy\`, \`tags\`, \`aliases\`, and timestamps. |
| \`canvases/*.canvas\` | JSON Canvas 1.0 | Open infinite whiteboard canvases. |
| \`knowledge-graph/concepts.jsonld\` | JSON-LD 1.1 | Personal Concept Graph with DSR memory state, calibration metrics, and provenance tags. |
| \`knowledge-graph/edges.json\` | JSON | Directed relations (\`prerequisite\`, \`confusable\`, \`part_of\`, \`transfers_to\`). |
| \`knowledge-graph/misconceptions.json\` | JSON | Recorded misconceptions, prior beliefs, and corrected mental models. |
| \`flashcards/cards.json\` | JSON | Full FSRS-6 spaced repetition cards and scheduling parameters. |
| \`flashcards/anki-export.tsv\` | Tab-Separated Values | Ready to import directly into Anki or any flashcard app. |
| \`learning-ledger/evidence-events.jsonl\` | NDJSON (1 JSON object/line) | Append-only learning evidence ledger (reviews, quizzes, Feynman, transfer probes, confidence, outcomes). |
| \`courses/courses.json\` | JSON | Courses, linked documents, and course studio items (explicitly tagged with provenance). |

## Provenance Vocabulary (\`provenanceOrigin\`)

Every record distinguishes human work, source material, and AI inference:

- \`source\` — Original document excerpt, highlight, or imported source text.
- \`human\` — Authored directly by the user.
- \`ai_inferred\` — Generated or inferred by an AI model (not yet human-verified).
- \`ai_verified_by_human\` — Originally AI-inferred, then explicitly reviewed and adopted by the user.

## Privacy Scope (\`privacyMode\`)

- \`standard\` — Normal workspace item.
- \`local_only\` — Restricted item; PageWise blocks sending this item to cloud AI providers.

## Extension Sections

${extensionLines}

## Manual Integrity Check

To verify integrity without PageWise: compute SHA-256 for every path listed in \`manifest.json -> fileChecksums\` and compare hex digests. Then sort all \`"<relPath>:<sha256>"\` lines lexicographically, join with \`\\n\`, and hash with SHA-256 to match \`bundleChecksumSha256\`.
`;
}
