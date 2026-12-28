import type { SandboxNotebookCell, SandboxTemplateId } from "./schemas";

export interface SandboxTemplateSpec {
  id: SandboxTemplateId;
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  defaultEntry: string;
  defaultOutputTab: "console" | "preview" | "sql";
  files: Array<{ path: string; content: string }>;
  notebookCells: SandboxNotebookCell[];
}

export const SANDBOX_TEMPLATES: readonly SandboxTemplateSpec[] = [
  {
    id: "python-data",
    nameVi: "Phân tích dữ liệu Python",
    nameEn: "Python Data Science",
    descVi: "CSV mẫu + script Python thống kê và vẽ biểu đồ matplotlib tự động.",
    descEn: "Sample CSV + Python script for summary stats and matplotlib charting.",
    defaultEntry: "analysis.py",
    defaultOutputTab: "console",
    files: [
      {
        path: "data/study_scores.csv",
        content: [
          "week,topic,hours,score",
          "1,Linear Algebra,4.5,76",
          "2,Calculus,5.0,81",
          "3,Probability,6.2,85",
          "4,Statistics,5.5,89",
          "5,Optimization,7.0,93",
          "6,Machine Learning,6.8,95",
        ].join("\n"),
      },
      {
        path: "analysis.py",
        content: [
          "import csv",
          "import statistics",
          "import matplotlib.pyplot as plt",
          "",
          "with open('/workspace/data/study_scores.csv', newline='', encoding='utf-8') as f:",
          "    rows = list(csv.DictReader(f))",
          "",
          "topics = [r['topic'] for r in rows]",
          "scores = [float(r['score']) for r in rows]",
          "hours = [float(r['hours']) for r in rows]",
          "",
          "print(f'Topics analyzed: {len(rows)}')",
          "print(f'Average score: {statistics.mean(scores):.2f}')",
          "print(f'Total study hours: {sum(hours):.1f}h')",
          "",
          "fig, ax = plt.subplots(figsize=(7, 3.6))",
          "ax.plot(topics, scores, marker='o', linewidth=2.2, color='#2563eb')",
          "ax.set_title('Weekly Study Score Progress')",
          "ax.set_ylabel('Score (%)')",
          "ax.set_ylim(65, 100)",
          "ax.grid(True, alpha=0.3)",
          "plt.xticks(rotation=20, ha='right')",
          "plt.tight_layout()",
        ].join("\n"),
      },
    ],
    notebookCells: [
      {
        id: "cell_py_1",
        kind: "markdown",
        source: "## Python Data Analysis Notebook\nExplore `/workspace/data/study_scores.csv` interactively.",
      },
      {
        id: "cell_py_2",
        kind: "python",
        source: "import csv\nwith open('/workspace/data/study_scores.csv') as f:\n    rows = list(csv.DictReader(f))\nprint(f'Loaded {len(rows)} rows:', rows[:2])",
      },
      {
        id: "cell_py_3",
        kind: "python",
        source: "avg = sum(float(r['score']) for r in rows) / len(rows)\nprint(f'Mean score = {avg:.2f}%')",
      },
    ],
  },
  {
    id: "js-ts-lab",
    nameVi: "Phòng lab JS / TypeScript",
    nameEn: "JS / TypeScript Lab",
    descVi: "Thuật toán TypeScript + đọc ghi tệp trực tiếp trong Workspace.",
    descEn: "TypeScript algorithm playground with direct Workspace file I/O.",
    defaultEntry: "main.ts",
    defaultOutputTab: "console",
    files: [
      {
        path: "utils.ts",
        content: [
          "export interface MetricPoint {",
          "  label: string;",
          "  value: number;",
          "}",
          "",
          "export function summarize(points: MetricPoint[]) {",
          "  const total = points.reduce((sum, p) => sum + p.value, 0);",
          "  const mean = points.length ? total / points.length : 0;",
          "  const max = points.reduce((best, p) => (p.value > best.value ? p : best), points[0]);",
          "  return { count: points.length, total, mean: Number(mean.toFixed(2)), top: max };",
          "}",
        ].join("\n"),
      },
      {
        path: "main.ts",
        content: [
          "import { summarize } from './utils.ts';",
          "",
          "const metrics = [",
          "  { label: 'Retrieval', value: 94.2 },",
          "  { label: 'Reasoning', value: 91.8 },",
          "  { label: 'Synthesis', value: 96.4 },",
          "];",
          "",
          "const summary = summarize(metrics);",
          "console.log('Summary:', summary);",
          "workspace.writeFile('output/summary.json', JSON.stringify(summary, null, 2));",
          "console.log('Saved output/summary.json');",
        ].join("\n"),
      },
    ],
    notebookCells: [
      {
        id: "cell_js_1",
        kind: "typescript",
        source: "const nums: number[] = [2, 3, 5, 7, 11, 13];\nconst sum = nums.reduce((a, b) => a + b, 0);\nconsole.log({ count: nums.length, sum, avg: (sum / nums.length).toFixed(2) });",
      },
    ],
  },
  {
    id: "react-web-app",
    nameVi: "Ứng dụng Web / React đa tệp",
    nameEn: "Multi-file React Web App",
    descVi: "Dự án React + CSS nhiều tệp chạy Live Preview tức thì trong iframe cô lập.",
    descEn: "Multi-file React + CSS project with live isolated iframe preview.",
    defaultEntry: "App.tsx",
    defaultOutputTab: "preview",
    files: [
      {
        path: "styles.css",
        content: [
          ".card-glow {",
          "  background: linear-gradient(135deg, rgba(37,99,235,0.08), rgba(16,185,129,0.08));",
          "}",
        ].join("\n"),
      },
      {
        path: "CounterCard.tsx",
        content: [
          "export function CounterCard({ label, value, onIncrement }: { label: string; value: number; onIncrement: () => void }) {",
          "  return (",
          "    <div className='card-glow rounded-2xl border border-slate-200 dark:border-slate-700 p-5 flex items-center justify-between'>",
          "      <div>",
          "        <div className='text-xs uppercase tracking-wider opacity-60'>{label}</div>",
          "        <div className='text-3xl font-bold mt-1'>{value}</div>",
          "      </div>",
          "      <button",
          "        onClick={onIncrement}",
          "        className='rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-sm font-medium transition-colors cursor-pointer'",
          "      >",
          "        +1",
          "      </button>",
          "    </div>",
          "  );",
          "}",
        ].join("\n"),
      },
      {
        path: "App.tsx",
        content: [
          "import { CounterCard } from './CounterCard.tsx';",
          "import './styles.css';",
          "",
          "export default function App() {",
          "  const [count, setCount] = useState(1);",
          "  return (",
          "    <main className='min-h-screen p-6 max-w-lg mx-auto flex flex-col justify-center gap-4'>",
          "      <h1 className='text-xl font-semibold'>PageWise Multi-file Sandbox</h1>",
          "      <p className='text-sm opacity-75'>Edit App.tsx, CounterCard.tsx, or styles.css and watch live updates.</p>",
          "      <CounterCard label='Active Streak' value={count} onIncrement={() => setCount((c) => c + 1)} />",
          "    </main>",
          "  );",
          "}",
        ].join("\n"),
      },
    ],
    notebookCells: [
      {
        id: "cell_web_1",
        kind: "markdown",
        source: "## Multi-file React App\nSwitch to **IDE Mode** to edit `App.tsx`, `CounterCard.tsx`, and `styles.css` with live preview.",
      },
    ],
  },
  {
    id: "sql-analytics",
    nameVi: "Truy vấn SQL & Dữ liệu",
    nameEn: "SQL & Data Explorer",
    descVi: "Tự nạp CSV/JSON vào SQLite và chạy truy vấn SQL phân tích tức thì.",
    descEn: "Auto-load CSV/JSON datasets into SQLite for instant SQL analytics.",
    defaultEntry: "query.sql",
    defaultOutputTab: "sql",
    files: [
      {
        path: "sales.csv",
        content: [
          "region,quarter,revenue,units",
          "APAC,Q1,124000,410",
          "APAC,Q2,148500,490",
          "EMEA,Q1,98000,320",
          "EMEA,Q2,112000,365",
          "NA,Q1,165000,520",
          "NA,Q2,189000,605",
        ].join("\n"),
      },
      {
        path: "query.sql",
        content: [
          "SELECT region,",
          "       COUNT(*) AS quarters,",
          "       SUM(revenue) AS total_revenue,",
          "       SUM(units) AS total_units,",
          "       ROUND(SUM(revenue) * 1.0 / SUM(units), 2) AS avg_unit_price",
          "FROM sales",
          "GROUP BY region",
          "ORDER BY total_revenue DESC;",
        ].join("\n"),
      },
    ],
    notebookCells: [
      {
        id: "cell_sql_1",
        kind: "sql",
        source: "SELECT region, SUM(revenue) AS total_revenue, SUM(units) AS total_units\nFROM sales\nGROUP BY region\nORDER BY total_revenue DESC;",
      },
    ],
  },
  {
    id: "blank",
    nameVi: "Sandbox trống",
    nameEn: "Blank Sandbox",
    descVi: "Bắt đầu với tệp `scratch.py` trống để tự viết hoặc để AI hỗ trợ.",
    descEn: "Start fresh with an empty `scratch.py` file for yourself or AI.",
    defaultEntry: "scratch.py",
    defaultOutputTab: "console",
    files: [
      {
        path: "scratch.py",
        content: "# PageWise Sandbox\nprint('Hello from PageWise Sandbox!')\n",
      },
    ],
    notebookCells: [
      {
        id: "cell_blank_1",
        kind: "python",
        source: "print('Hello from PageWise Notebook!')",
      },
    ],
  },
];

export function getSandboxTemplate(id: SandboxTemplateId): SandboxTemplateSpec {
  return SANDBOX_TEMPLATES.find((t) => t.id === id) ?? SANDBOX_TEMPLATES[0];
}
