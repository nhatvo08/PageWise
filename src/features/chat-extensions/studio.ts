import { extensionTranslations, type Locale } from "@/lib/i18n/translations";
import { pluginManifestV2, type Collection, type ExtensionSecretDTO, type Preferences, type Spec, type Tier } from "./schemas";

export type Text = typeof extensionTranslations.vi;
export type Entry = { id: string; spec: Spec; enabled: boolean; tier: Tier; source: string };
type Option = { id: string; name: string };
export type StudioData = Record<Collection, Entry[]> & {
  preferences: Preferences; cliAvailable: boolean; secrets: ExtensionSecretDTO[];
  providers: (Option & { model: string })[]; projects: Option[]; assistants: Option[];
};
export const csv = (s: string) => s.split(",").map(v => v.trim()).filter(Boolean);
export const pretty = (value: unknown) => JSON.stringify(value,null,2);
export const schemaFor = (key: string, type = "string") => ({
  type: "object", properties: { [key]: { type } }, required: [key],
});
export function starterGallery(locale: Locale) {
  const vi = locale === "vi";
  const packages = [
    { id: "web-api", name: vi ? "Tra cứu GitHub" : "GitHub API explorer",
      description: vi ? "Tra cứu thông tin kho công khai qua GitHub REST." : "Look up a public repository with GitHub REST.",
      tools: [{ kind: "http", slug: "repo_info", name: "GitHub", inputSchema: schemaFor("repo"),
        config: { url: "https://api.github.com/repos/{{repo}}", headers: { "User-Agent": "PageWise" },
          allowedDomains: ["api.github.com"], mock: { full_name: "example/repo", stargazers_count: 4 } } }] },
    { id: "data-lab", name: vi ? "Phân tích CSV" : "Workspace CSV analyst",
      description: vi ? "Thống kê số hàng, số cột và tiêu đề trong Workspace." : "Count rows and columns and inspect CSV headers.",
      tools: [{ kind: "js_sandbox", name: "CSV", slug: "csv_profile", inputSchema: schemaFor("path"),
        config: { code: "const [columns, ...rows] = workspace.readCsv(args.path);\nreturn {columns, count: columns.length, rows: rows.length};" } }],
      skills: [{ name: "CSV", slug: "csv-analyst", triggers: { fileKinds: ["csv"] }, boundToolIds: ["csv_profile"],
        instructionsMarkdown: "Run custom_csv_profile on the CSV. Check headers and missing values before summarizing." }] },
    { id: "git-helper", name: vi ? "Trợ lý Git" : "Local Git helper",
      description: "git status --short --branch", tools: [{ kind: "cli", name: "Git status", slug: "git_status",
        confirmOnExecute: true, config: { command: "git", args: ["status","--short","--branch"] } }] },
    { id: "research", name: vi ? "Nghiên cứu chuyên sâu" : "Deep research",
      description: vi ? "Lập câu hỏi, đối chiếu và tổng hợp với /research." : "Plan, critique and synthesize with /research.",
      commands: [{ name: "Research", slug: "research", argsSchema: schemaFor("topic"), mode: "workflow", steps: [
        { id: "plan", kind: "sub_prompt", prompt: "Break {{input.topic}} into three research questions. State assumptions." },
        { id: "critique", kind: "sub_prompt", prompt: "Evaluate evidence and counterarguments for {{steps.plan.output}}. Flag unverifiable claims." },
        { id: "brief", kind: "sub_prompt", prompt: "Write a concise brief on {{input.topic}} using {{steps.critique.output}}. Include uncertainties." },
      ] }] },
    { id: "editor", name: vi ? "Biên tập song ngữ" : "Bilingual technical editor",
      description: "/edit-tech --lang=vi|en", commands: [{ name: "Edit", slug: "edit-tech",
        argsSchema: { properties: { lang: { type: "string", enum: ["vi","en"], default: locale } } },
        promptTemplate: "Edit this technical text in {{lang}}. Preserve code, citations and terminology. List ambiguities.\n{{input}}" }] },
    { id: "clean-output", name: vi ? "Chuẩn hóa văn bản" : "Auto-format responses",
      description: vi ? "Xóa dòng trống thừa ngoài khối mã." : "Collapse extra blank lines outside code blocks.",
      hooks: [{ slug: "spacing", name: "Spacing", event: "after_response", actionKind: "js_sandbox",
        config: { code: "return args.split(/(\x60\x60\x60[\\s\\S]*?\x60\x60\x60|~~~[\\s\\S]*?~~~)/).map((s,i)=> i%2 ? s : s.replace(/\\n{3,}/g,'\\n\\n')).join('')" } }] },
  ];
  return packages.map(p => pluginManifestV2.parse({ ...p, schemaVersion: 2, version: "1.0.0" }));
}
