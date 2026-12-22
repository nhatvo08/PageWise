import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { parseHTML } from "linkedom";
import { ArtifactStudioShell, buildArtifactSeed, useArtifactStudio, type TemplateKind, type VersionedStudioArtifact } from "@/features/artifacts";

describe("Studio interactions", () => {
  let root: Root;
  let host: HTMLElement;
  const save = vi.fn(async (artifact: VersionedStudioArtifact, code: string) => ({ ...artifact, code }));
  beforeEach(() => {
    const { window } = parseHTML("<html><body><main></main></body></html>");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ revisions: [] })));
    vi.stubGlobal("window",window);
    vi.stubGlobal("document",window.document);
    vi.stubGlobal("React",React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
    host = window.document.querySelector("main")!;
    root = createRoot(host);
    save.mockClear();
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });

  const artifacts = (["chart","flashcards","pptx","xlsx"] as TemplateKind[]).map(kind => ({
    ...buildArtifactSeed(kind,"en"), id: kind, artifactKey: kind, version: 1, totalVersions: 1, source: "user" as const,
  }));

  function show(id: string) {
    act(() => root.render(createElement(ArtifactStudioShell, {
      artifacts, activeArtifactId: id, locale: "en", onClose: vi.fn(), onSelectArtifact: vi.fn(), onSaveRevision: save,
    })));
  }
  function button(name: string) {
    const match = [...host.querySelectorAll("button")].find(b => b.title === name || b.textContent?.trim() === name);
    if (!match) throw new Error("Missing button " + name);
    return match;
  }
  function click(name: string) {
    act(() => button(name).click());
  }

  it("keeps each draft when switching editors, undoes, redoes and saves the edited source", async () => {
    show("chart");
    click("Area");
    expect(host.querySelector("polygon")).toBeTruthy();
    show("pptx");
    click("Duplicate");
    expect(host.textContent).toContain("2 / 3");
    show("chart");
    expect(host.querySelector("polygon")).toBeTruthy();
    click("Undo (Ctrl+Z)");
    expect(host.querySelector("polygon")).toBeNull();
    click("Redo (Ctrl+Shift+Z)");
    await act(async () => { button("Save").click(); });
    expect(JSON.parse(save.mock.calls[0][1]).type).toBe("area");
    show("pptx");
    expect(host.textContent).toContain("1 / 3");
  });

  it("retains edits when reopening a pane and isolates other chat sessions", () => {
    function Workspace({ session, open }: { session: string; open: boolean }) {
      const { draftStore } = useArtifactStudio({ sessionId: session, messages: [], streaming: false });
      return open ? createElement(ArtifactStudioShell, {
        artifacts, draftStore, activeArtifactId: "chart", locale: "en",
        onClose: vi.fn(), onSelectArtifact: vi.fn(), onSaveRevision: save,
      }) : null;
    }
    const render = (session: string, open: boolean) =>
      act(() => root.render(createElement(Workspace, { session, open })));
    render("one",true);
    click("Area");
    render("one",false);
    render("one",true);
    expect(host.querySelector("polygon")).toBeTruthy();
    render("two",true);
    expect(host.querySelector("polygon")).toBeNull();
  });

  it("grades a round and starts a new queue for missed cards only", () => {
    show("flashcards");
    click("Flip card");
    click("Missed");
    click("Flip card");
    click("Known");
    click("Review missed cards");
    expect(host.textContent).toContain("1 / 1");
    expect(host.textContent).toContain("Which triangles");
    click("Add card");
    expect(host.querySelectorAll("textarea")).toHaveLength(2);
  });

  it("adds a worksheet and supports reversible deletion", () => {
    show("xlsx");
    click("Add sheet");
    expect(host.textContent).toContain("Sheet2");
    click("Delete sheet");
    expect(host.textContent).not.toContain("Sheet2");
    click("Undo (Ctrl+Z)");
    expect(host.textContent).toContain("Sheet2");
  });
});
