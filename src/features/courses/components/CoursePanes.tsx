"use client";

import React from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { Stage } from "./useNotebookStage";
import { GripVertical } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import type { MobilePane } from "./CourseNotebookWorkspace";

const NOTEBOOK_LAYOUT_KEY = "pw_course_notebook_layout_v1";

interface CoursePanesProps {
  stage: Stage;
  stageNode: React.ReactNode;
  isDesktop: boolean;
  showLeft: boolean;
  sourcesNode: React.JSX.Element;
  chatNode: React.JSX.Element;
  showRight: boolean;
  studioNode: React.JSX.Element;
  mobilePane: MobilePane;
}

export function CoursePanes({
  stage,
  stageNode,
  isDesktop,
  showLeft,
  sourcesNode,
  chatNode,
  showRight,
  studioNode,
  mobilePane,
}: CoursePanesProps) {
  const { t } = useApp();
  const split = Boolean(stage.active && !stage.hidden);
  const tab = (pane: "chat" | "studio") => (
    <button
      className={
        "flex-1 rounded-lg py-2 text-xs font-medium " + (stage.side === pane ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "")
      }
      onClick={() => stage.switchTo(pane)}
    >
      {t(pane === "chat" ? "nbChat" : "nbStudio")}
    </button>
  );
  const panel = (id: string, node: React.ReactNode, visible = true) => (
    <div id={"pw-" + id} tabIndex={-1} className={visible ? "h-full min-h-0 flex-1 outline-[var(--accent)]" : "hidden"}>
      {node}
    </div>
  );
  return (
    <div className="flex-1 overflow-hidden p-2 sm:p-3">
      {isDesktop ? (
        <PanelGroup
          direction="horizontal"
          autoSaveId={split ? "pw_course_research_layout_v1" : NOTEBOOK_LAYOUT_KEY}
          className="h-full"
        >
          {showLeft && (
            <>
              <Panel id="sources" order={1} defaultSize={split ? 20 : 24} minSize={18} maxSize={38} className="h-full">
                <div
                  className="h-full rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {panel("sources", sourcesNode)}
                </div>
              </Panel>
              <PanelResizeHandle className="mx-1 flex w-2 items-center justify-center cursor-col-resize opacity-40 hover:opacity-100">
                <GripVertical className="h-4 w-4" />
              </PanelResizeHandle>
            </>
          )}

          {split && (
            <>
              <Panel
                id="stage"
                order={2}
                defaultSize={48}
                minSize={40}
                maxSize={55}
                className="overflow-hidden rounded-2xl border border-[var(--border-subtle)]"
              >
                {stageNode}
              </Panel>
              <PanelResizeHandle className="mx-1 flex w-2 items-center opacity-40">
                <GripVertical size={16} />
              </PanelResizeHandle>
            </>
          )}
          <Panel id="chat" order={3} defaultSize={split ? 32 : 46} minSize={split ? 24 : 30} className="h-full">
            <div
              className="h-full rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex h-full flex-col">
                {split && (
                  <nav className="flex p-1">
                    {tab("chat")}
                    {tab("studio")}
                  </nav>
                )}
                {panel("chat", chatNode, !split || stage.side === "chat")}
                {split && panel("studio", studioNode, stage.side === "studio")}
              </div>
            </div>
          </Panel>

          {!split && showRight && (
            <>
              <PanelResizeHandle className="mx-1 flex w-2 items-center justify-center cursor-col-resize opacity-40 hover:opacity-100">
                <GripVertical className="h-4 w-4" />
              </PanelResizeHandle>
              <Panel id="studio" order={4} defaultSize={30} minSize={22} maxSize={42} className="h-full">
                <div
                  className="h-full rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {panel("studio", studioNode)}
                </div>
              </Panel>
            </>
          )}
        </PanelGroup>
      ) : (
        <div
          className="h-full rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {panel("sources", sourcesNode, mobilePane === "sources")}
          {panel("chat", chatNode, mobilePane === "chat" || (mobilePane === "stage" && !split))}
          {panel("studio", studioNode, mobilePane === "studio")}
          {mobilePane === "stage" && split && stageNode}
        </div>
      )}
    </div>
  );
}
