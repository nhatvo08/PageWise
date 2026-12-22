"use client";

import React from "react";
import { GripVertical } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import type { MobilePane } from "./CourseNotebookWorkspace";

const NOTEBOOK_LAYOUT_KEY = "pw_course_notebook_layout_v1";

interface CoursePanesProps {
  isDesktop: boolean;
  showLeft: boolean;
  sourcesNode: React.JSX.Element;
  chatNode: React.JSX.Element;
  showRight: boolean;
  studioNode: React.JSX.Element;
  mobilePane: MobilePane;
}

export function CoursePanes({
  isDesktop, showLeft, sourcesNode, chatNode, showRight, studioNode, mobilePane,
}: CoursePanesProps) {
  return (
    <div className="flex-1 overflow-hidden p-2 sm:p-3">
      {isDesktop ? (
        <PanelGroup
          direction="horizontal"
          autoSaveId={NOTEBOOK_LAYOUT_KEY}
          className="h-full"
        >
          {showLeft && (
            <>
              <Panel
                id="sources"
                order={1}
                defaultSize={24}
                minSize={18}
                maxSize={38}
                className="h-full"
              >
                <div
                  className="h-full rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {sourcesNode}
                </div>
              </Panel>
              <PanelResizeHandle className="mx-1 flex w-2 items-center justify-center cursor-col-resize opacity-40 hover:opacity-100">
                <GripVertical className="h-4 w-4" />
              </PanelResizeHandle>
            </>
          )}

          <Panel id="chat" order={2} defaultSize={46} minSize={30} className="h-full">
            <div
              className="h-full rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {chatNode}
            </div>
          </Panel>

          {showRight && (
            <>
              <PanelResizeHandle className="mx-1 flex w-2 items-center justify-center cursor-col-resize opacity-40 hover:opacity-100">
                <GripVertical className="h-4 w-4" />
              </PanelResizeHandle>
              <Panel
                id="studio"
                order={3}
                defaultSize={30}
                minSize={22}
                maxSize={42}
                className="h-full"
              >
                <div
                  className="h-full rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {studioNode}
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
          {mobilePane === "sources" && sourcesNode}
          {mobilePane === "chat" && chatNode}
          {mobilePane === "studio" && studioNode}
        </div>
      )}
    </div>
  );
}
