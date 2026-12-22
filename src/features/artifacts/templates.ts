import { toSvg } from "./scene";
import { designTemplate } from "./design";
import { translations, type Locale } from "@/lib/i18n/translations";
import type { ArtifactKind, StudioArtifact } from "./schemas";

export const templateNames = {
  docx: "studioDocs", xlsx: "studioSheets", pptx: "studioSlides",
  whiteboard: "studioBoard", svg: "studioDesign", mermaid: "studioDiagram",
  chart: "studioChart", html: "studioWeb", latex: "studioMath", flashcards: "studioCards",
  markdown: "studioNotes", react: "React", json: "studioData", ics: "studioCalendar",
  csv: "CSV", code: "studioCode",
} as const satisfies Partial<Record<ArtifactKind, string>>;

export type TemplateKind = keyof typeof templateNames;
export type ArtifactSeed = Pick<StudioArtifact, "kind" | "title" | "codeLang" | "code">;

export function templateTitle(kind: TemplateKind, locale: Locale) {
  const key = templateNames[kind];
  return key === "React" || key === "CSV" ? key : translations[locale][key];
}

export function buildArtifactSeed(kind: TemplateKind, locale: Locale, name = ""): ArtifactSeed {
  const t = translations[locale];
  const title = name.trim() || templateTitle(kind, locale);
  const plain = title.replace(/[<>&"{}]/g, " ");
  const rows = [
    [t.studioWeek, t.studioMinutes], ["01", 25], ["02", 45], ["03", 35],
    [t.studioTotal, "=SUM(B2:B4)"],
  ];
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  const codeLang = kind === "react" ? "tsx" : kind === "code" ? "js" : kind;
  const source = (): string => {
    switch (kind) {
      case "docx":
      case "markdown":
        return "# " + title + "\n\n" + t.studioIntro + "\n\n## " + t.studioStart + "\n\n- [ ] " + t.studioApply + "\n- [ ] " + t.studioReview;
      case "xlsx": return json({ sheets: [{ name: "Sheet1", rows }] });
      case "csv": return rows.map(row => row.join(",")).join("\n");
      case "pptx": return json({ theme: "corporate", slides: [
        { title, subtitle: t.studioIntro, layout: "title" },
        { title: t.studioStart, bullets: [t.studioApply, t.studioReview] },
      ] });
      case "whiteboard": return json({ cards: [
        { x: 10, y: 24, color: "yellow", text: t.studioStart },
        { x: 194, y: 62, color: "blue", text: t.studioApply },
        { x: 38, y: 226, color: "pink", text: t.studioReview },
      ] });
      case "mermaid": return "flowchart TD\n  A[" + t.studioStart + "] --> B[" + t.studioApply + "]\n  B --> C[" + t.studioReview + "]\n  C --> B";
      case "svg": return toSvg(designTemplate("poster",title));
      case "chart": return json({ type: "bar", labels: ["01", "02", "03", "04", "05"], values: [25,45,35,60,50] });
      case "flashcards": return json({ cards: [
        { front: t.studioQuestion, back: t.studioAnswer },
        { front: t.studioQuestion2, back: t.studioAnswer2 },
      ] });
      case "html": return '<!doctype html>\n<html lang="' + locale + '">\n<head><title>' + plain + '</title>\n' +
        '<style>body{font:18px system-ui;text-align:center;background:#f1f4ff;color:#282950;padding:15vh 1rem}button{background:#4e48cf;color:white;padding:12px 24px;border:0;border-radius:99px;font:inherit;cursor:pointer}</style></head>\n' +
        '<body>\n<h1>' + plain + '</h1>\n<p>' + t.studioIntro + '</p>\n<button onclick="this.textContent=++count">0</button>\n<script>let count=0</script>\n</body></html>';
      case "react": return 'export default function App() {\n  const [count, setCount] = useState(0);\n  return <main className="p-10 text-center">\n    <h1 className="mb-6 text-3xl font-bold">' + plain + '</h1>\n    <button className="rounded-full bg-indigo-600 px-6 py-3 text-white" onClick={() => setCount(count + 1)}>+ {count}</button>\n  </main>;\n}';
      case "latex": return "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";
      case "json": return json({ title, steps: [t.studioStart, t.studioApply, t.studioReview] });
      case "code": return 'const message = ' + JSON.stringify(title) + ';\nconsole.log(message);';
      case "ics": {
        const day = new Date().toISOString().slice(0,10).replaceAll("-", "");
        return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PageWise//Studio//EN",
          "BEGIN:VEVENT", "UID:" + Date.now() + "@pagewise", "DTSTAMP:" + day + "T000000Z",
          "DTSTART;VALUE=DATE:" + day, "SUMMARY:" + title.replace(/([\\,;])/g, "\\$1"),
          "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
      }
    }
  };
  return { kind, title, codeLang, code: source() };
}
