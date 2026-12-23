import { BookOpen, MessageSquare, Sparkles, Files } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { MobilePane } from "./CourseNotebookWorkspace";
export function NotebookMobileTabs({
  mobilePane,
  setMobilePane,
  count,
  sources,
  stage,
}: {
  mobilePane: MobilePane;
  setMobilePane: (v: MobilePane) => void;
  count: number;
  sources: number;
  stage: boolean;
}) {
  const { t } = useApp();
  return (
    <>
      {" "}
      {/* Mobile Pane Switcher */}
      {
        <div
          className="grid grid-flow-col auto-cols-fr border-b p-1 text-xs"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              {
                id: "sources" as const,
                label: `${t("nbSources")} (${sources})`,
                icon: BookOpen,
              },
              ...(stage ? [{ id: "stage" as const, label: t("nbStage"), icon: Files }] : []),
              { id: "chat" as const, label: t("nbChat"), icon: MessageSquare },
              {
                id: "studio" as const,
                label: `${t("nbStudio")} (${count})`,
                icon: Sparkles,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mobilePane === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobilePane(tab.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      }
    </>
  );
}
