import { useState, useEffect, useCallback } from "react";
import { apiFetch } from "@/shared/api/http-client";
import { attachCourseSourceApi } from "../api";
import type { SourceInspectionTarget as Target } from "./SourceGuideViewer";
import type { CourseDetail } from "../schemas";
import type { MobilePane } from "./CourseNotebookWorkspace";

export function useNotebookStage(
  course: CourseDetail,
  refresh: () => Promise<void>,
  select: React.Dispatch<React.SetStateAction<string[]>>,
  mobile: (pane: MobilePane) => void,
  left: (show: boolean) => void,
  right: (show: boolean) => void,
) {
  const [tabs, setTabs] = useState<Target[]>([]),
    [active, setActive] = useState<Target | null>(null),
    [hidden, hide] = useState(false);
  const [dragging, drag] = useState(false),
    [status, report] = useState(""),
    [compare, pair] = useState<Target | null>(null);
  const [side, switchTo] = useState<"chat" | "studio">("chat");
  const open = useCallback(
    (target: Target | null, other?: Target) => {
      if (!target) return;
      const list = other ? [target, other] : [target];
      setTabs((prev) => [...prev.filter((x) => !list.some((v) => v.documentId === x.documentId)), ...list]);
      setActive({ ...target });
      pair(other || null);
      hide(false);
      mobile("stage");
    },
    [mobile],
  );
  function close(id: string) {
    const next = tabs.filter((v) => v.documentId !== id);
    setTabs(next);
    if (active?.documentId === id) setActive(next.at(-1) || null);
    pair(null);
    if (!next.length) mobile("chat");
  }
  const remember = useCallback((id: string, n: number) => {
    setTabs((prev) => prev.map((tab) => (tab.documentId === id ? { documentId: id, unitIndex: n } : tab)));
  }, []);
  useEffect(() => {
    if (!course.documents.some((doc) => doc.ocrStatus === "processing")) return;
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [course.documents, refresh]);
  const updated = useCallback(
    (ids: string[]) => {
      select((prev) => [...new Set([...prev, ...ids])]);
      void refresh();
    },
    [select, refresh],
  );
  useEffect(() => {
    const valid = new Set(course.documents.map((d) => d.id));
    select((prev) => prev.filter((id) => valid.has(id)));
    setTabs((prev) => prev.filter((d) => valid.has(d.documentId)));
    if (active && !valid.has(active.documentId)) {
      setActive(null);
      mobile("chat");
    }
    if (compare && !valid.has(compare.documentId)) pair(null);
  }, [course.documents, active, compare, select, mobile]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === "\\") {
        e.preventDefault();
        if (!active && course.documents[0]) open({ documentId: course.documents[0].id });
        else {
          hide(!hidden);
          mobile(hidden ? "stage" : "chat");
        }
      }
      if (["1", "2", "3"].includes(e.key)) {
        e.preventDefault();
        const pane = e.key === "1" ? "sources" : e.key === "2" ? "chat" : "studio";
        if (pane === "sources") left(true);
        else switchTo(pane);
        if (pane === "studio") right(true);
        mobile(pane);
        requestAnimationFrame(() => document.querySelector<HTMLElement>("#pw-" + pane)?.focus());
      }
    }
    window.addEventListener("keydown", keys);
    window.addEventListener("pw-indexed", refresh);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("pw-indexed", refresh);
    };
  }, [active, course.documents, hidden, mobile, open, left, right, refresh]);
  async function drop(e: React.DragEvent) {
    drag(false);
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files),
      ids: string[] = [],
      errors: string[] = [];
    for (const [i, file] of files.entries()) {
      report(i + 1 + "/" + files.length + " · " + file.name);
      try {
        const body = new FormData();
        body.append("file", file);
        const { id } = await apiFetch<{ id: string }>("/api/documents", { method: "POST", body });
        await attachCourseSourceApi(course.id, { type: "document", documentId: id, role: "core" });
        ids.push(id);
      } catch (err) {
        errors.push(file.name + " · " + String(err));
      }
    }
    updated(ids);
    report(errors.join(" · "));
  }
  return {
    remember,
    tabs,
    active,
    compare,
    side,
    switchTo,
    open,
    close,
    hide,
    hidden,
    updated,
    dragging,
    status,
    report,
    dragProps: {
      onDrop: drop,
      onDragOver: (e: React.DragEvent) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          drag(true);
        }
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) drag(false);
      },
    },
  };
}
export type Stage = ReturnType<typeof useNotebookStage>;
