"use client";

import { memo, useLayoutEffect, useRef, type ComponentProps } from "react";
import { CanvasNodeCard } from "./CanvasNodeCard";
import { computeAutosizeNodeDimensions } from "./engine/autosize";
import type { CanvasStage } from "./CanvasStage";
import type { QuickConnectState } from "./CanvasQuickConnectPopover";
import type { useCanvasStageGestures } from "./useCanvasStageGestures";

type Events = Pick<ComponentProps<typeof CanvasStage>,
  "ctrl" | "boardRef" | "onOpenTableEditor" | "onSaveLinkedNote" | "onOpenContextMenu" |
  "onOpenNote" | "onOpenNoteById" | "onOpenNoteByTitle" | "onJumpToPage" | "onOpenDocument"
> & {
  g: ReturnType<typeof useCanvasStageGestures>;
  setQuickConnect: (next: QuickConnectState) => void;
};

// The event handlers need the latest selection and camera, but changing either
// should not invalidate every card's render props.
export function useStageEvents(value: Events) {
  const events = useRef(value);
  useLayoutEffect(() => { events.current = value; });
  return events;
}

type Props = Omit<ComponentProps<typeof CanvasNodeCard>, `on${string}`> & {
  events: React.RefObject<Events>;
  hasTableEditor: boolean;
};

export const CanvasStageCard = memo(function CanvasStageCard({ events, hasTableEditor, ...props }: Props) {
  const { node, selected } = props;
  return (
    <CanvasNodeCard
      {...props}
      onSelect={(e) => {
        if (e.shiftKey) {
          events.current.ctrl.selectSingleNode(node.id, true);
        } else if (!selected) {
          events.current.ctrl.selectSingleNode(node.id, false);
        }
      }}
      onStartDrag={(e) => {
        const ids = selected
          ? new Set(events.current.ctrl.selectedNodeIds)
          : new Set([node.id]);
        events.current.g.startDragNodes(ids, e);
      }}
      onStartResize={(handle, e) => events.current.g.startResizeNode(node, handle, e)}
      onStartRotate={(e) => events.current.g.startRotateNode(node, e)}
      onStartDragParam={(handle) => events.current.g.startDragShapeParam(node.id, handle)}
      onStartConnect={(side, e, offset, rowIndex) =>
        events.current.g.startConnect(node.id, side, e, offset, rowIndex)
      }
      onCompleteConnect={(side, offset, rowIndex) =>
        events.current.g.completeConnectOnNode(node, side, offset, rowIndex)
      }
      onQuickClone={(side, anchorEl) => {
        const rect = events.current.boardRef.current?.getBoundingClientRect();
        if (anchorEl && rect) {
          const br = anchorEl.getBoundingClientRect();
          events.current.setQuickConnect({
            sourceNode: node,
            side,
            screenX: br.left - rect.left + br.width / 2 - 114,
            screenY: br.top - rect.top + br.height + 6,
          });
        } else {
          events.current.ctrl.quickCloneFromNode(node, side);
        }
      }}
      onAutosize={() => {
        const nextSize = computeAutosizeNodeDimensions(node);
        events.current.ctrl.updateNodesByIds(new Set([node.id]), nextSize, true);
      }}
      onStartEdit={() => events.current.ctrl.setEditingNodeId(node.id)}
      onStopEdit={() => events.current.ctrl.setEditingNodeId(null)}
      onOpenTableEditor={
        hasTableEditor
          ? () => {
              events.current.ctrl.selectSingleNode(node.id, false);
              events.current.onOpenTableEditor?.(node.id);
            }
          : undefined
      }
      onUpdateNode={(patch, recordHistory = true) =>
        events.current.ctrl.updateNodesByIds(new Set([node.id]), patch, recordHistory)
      }
      onPushHistorySnapshot={() => events.current.ctrl.pushHistorySnapshot()}
      onSaveLinkedNote={(...args) => events.current.onSaveLinkedNote?.(...args)}
      onOpenContextMenu={(e) => {
        if (!selected) events.current.ctrl.selectSingleNode(node.id, false);
        const rect = events.current.boardRef.current?.getBoundingClientRect();
        const wp = events.current.g.clientToWorld(e.clientX, e.clientY);
        events.current.onOpenContextMenu({
          screenX: e.clientX - (rect?.left ?? 0),
          screenY: e.clientY - (rect?.top ?? 0),
          worldX: wp.x,
          worldY: wp.y,
          target: { kind: "node", node },
        });
      }}
      onOpenNote={(...args) => events.current.onOpenNote?.(...args)}
      onOpenNoteById={(...args) => events.current.onOpenNoteById?.(...args)}
      onOpenNoteByTitle={(...args) => events.current.onOpenNoteByTitle?.(...args)}
      onJumpToPage={(...args) => events.current.onJumpToPage?.(...args)}
      onOpenDocument={(...args) => events.current.onOpenDocument?.(...args)}
    />
  );
});
