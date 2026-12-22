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

  it("groups by feature, keeps the selected file, and opens the launcher from plus",()=>{
    const more = [...artifacts,{...artifacts[0],id:"second",artifactKey:"second",title:"Second chart"}];
    function Workspace(){
      const [active,setActive] = React.useState("chart");
      return createElement(ArtifactStudioShell,{artifacts:more,activeArtifactId:active,locale:"en",
        onClose:vi.fn(),onSelectArtifact:setActive,onCreate:async()=>{}});
    }
    act(()=>root.render(createElement(Workspace)));
    const tabs=()=>host.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    expect(tabs()).toHaveLength(4);
    click("Area");
    click("Create an artifact");
    expect(host.querySelector('input[placeholder="Optional title"]')).toBeTruthy();
    act(()=>tabs()[1].click());
    expect(host.querySelector('[aria-selected="true"]')?.getAttribute("aria-label")).toBe("Flashcards");
    act(()=>tabs()[0].click());
    expect(host.querySelector('svg[aria-label="Chart"] polygon')).toBeTruthy();
    click("Hide tab · Chart");
    expect(tabs()).toHaveLength(3);
    expect(host.querySelector('option[value="second"]')).toBeTruthy();
  });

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

  it("keeps an early open through initialization but closes on session switch", async () => {
    let studio!: ReturnType<typeof useArtifactStudio>;
    function Workspace({ sessionId }: { sessionId: string | null }) {
      studio = useArtifactStudio({ sessionId, messages: [], streaming: false });
      return null;
    }
    const render = (sessionId: string | null) =>
      act(async () => { root.render(createElement(Workspace, { sessionId })); });
    await render(null);
    act(() => studio.setOpen(true));
    await render("one");
    expect(studio.open).toBe(true);
    await render("two");
    expect(studio.open).toBe(false);
  });

  it("opens new streamed artifacts once and drops incomplete fences when the stream ends", async () => {
    let studio!: ReturnType<typeof useArtifactStudio>;
    const earlier = {
      id: "old", role: "assistant",
      content: '```mermaid title="First"\nflowchart TD\n A --> B\n```',
    };
    function Workspace({ content, streaming }: { content: string; streaming: boolean }) {
      studio = useArtifactStudio({
        sessionId: "reader", streaming, autoOpen: streaming,
        messages: [earlier, { id: "reply", role: "assistant", content }],
      });
      return null;
    }
    const showReply = (content: string, streaming: boolean) =>
      act(async () => { root.render(createElement(Workspace, { content, streaming })); });

    await showReply("", false);
    expect(studio.open).toBe(false);
    const partial = '```flashcards id="reader-1-flashcards"\n{"cards":[{"front":"Q"';
    await showReply(partial, true);
    expect(studio.open).toBe(true);
    expect(studio.activeArtifactId).toBe("reply:art-0");
    act(() => studio.setOpen(false));
    await showReply(partial + ',"back":"A"', true);
    expect(studio.open).toBe(false);
    expect(studio.artifacts.at(-1)?.code).toContain('"back"');
    await showReply(partial, false);
    expect(studio.artifacts.map(a => a.title)).toEqual(["First"]);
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
