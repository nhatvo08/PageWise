import { CourseCitationMarkdown } from "./CourseCitationMarkdown";
import type { CourseStudioItem, CrossDocCitation } from "../schemas";
export function StudioTimelineView({ item, inspect }: { item: CourseStudioItem; inspect: (c: CrossDocCitation) => void }) {
  const events = item.payload.events as { title: string; label: string; points: string[]; cite: number }[];
  return (
    <ol className="ml-2 border-l-2 border-[var(--accent)]">
      {events.map((v, i) => (
        <li key={i} className="relative space-y-2 pb-5 pl-5 text-sm">
          <span className="absolute -left-[7px] top-1 size-3 rounded-full bg-[var(--accent)]" />
          <small className="font-semibold text-[var(--accent)]">{v.label || i + 1}</small>
          <h4 className="font-bold">{v.title}</h4>
          <CourseCitationMarkdown
            content={v.points.join("\n\n") + " [" + v.cite + "]"}
            citations={item.citations}
            onInspectCitation={inspect}
          />
        </li>
      ))}
    </ol>
  );
}
