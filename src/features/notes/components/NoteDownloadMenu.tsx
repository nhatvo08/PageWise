"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileCode, FileJson, FileText, Loader2, NotebookText, Printer, Text } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { downloadBlobFile } from "@/components/viewer/svg-export";
import { createNoteFile, noteFilename, printNote, WordSizeError, type NoteFormat } from "../note-download";
import type { DownloadableNote } from "../note-markdown";
import { AnchoredMenu } from "./AnchoredMenu";

export function NoteDownloadMenu({ note }: { note: DownloadableNote }) {
  const { t, locale } = useApp();
  const trigger = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formats = [
    ["md", "Markdown", NotebookText],
    ["docx", "Word", FileText],
    ["txt", t("notePlainText"), Text],
    ["html", "HTML", FileCode],
    ["json", "JSON", FileJson],
    ["pdf", t("notePrintPdf"), Printer],
  ] as const;

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => choices.current?.querySelector("button")?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  async function download(format: NoteFormat) {
    const title = note.title.trim() || t("untitledNote");
    setBusy(true);
    setError("");
    try {
      const blob = await createNoteFile({ ...note, title }, format, locale);
      if (format === "pdf") printNote(blob, title);
      else downloadBlobFile(blob, noteFilename(title, format));
      setOpen(false);
      trigger.current?.focus();
    } catch (e) {
      setError(t(e instanceof WordSizeError ? "noteWordTooLarge" : "noteDownloadError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
        style={{
          color: open ? "var(--accent)" : "var(--text-secondary)",
          backgroundColor: open ? "var(--accent-soft)" : "var(--bg-elevated)",
          borderColor: open ? "var(--accent)" : "var(--border-subtle)",
        }}
        title={t("downloadNote")}
        aria-label={t("downloadNote")}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={busy}
        onClick={() => { setError(""); setOpen(!open); }}
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      </button>
      <AnchoredMenu open={open} anchorRef={trigger} onClose={() => setOpen(false)} width={224}>
        <div
          ref={choices}
          onKeyDown={(event) => {
            if (event.key === "Escape" || event.key === "Tab") {
              trigger.current?.focus();
              setOpen(false);
              return;
            }
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const items = Array.from(event.currentTarget.querySelectorAll("button"));
            const current = items.indexOf(document.activeElement as HTMLButtonElement);
            const step = event.key === "ArrowDown" ? 1 : -1;
            const index = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
              (current + step + items.length) % items.length;
            items[index]?.focus();
          }}
        >
          <p className="px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]">{t("downloadNote")}</p>
          {formats.map(([format, label, Icon]) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              disabled={busy}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs hover:bg-[var(--bg-secondary)] focus-visible:bg-[var(--accent-soft)] cursor-pointer disabled:opacity-60"
              onClick={() => void download(format)}
            >
              <Icon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              {label}
              {format !== "pdf" && <span className="ml-auto font-mono text-[11px] text-[var(--text-muted)]">.{format}</span>}
            </button>
          ))}
          {error && <p role="alert" className="px-2.5 py-1 text-xs text-[var(--danger)]">{error}</p>}
        </div>
      </AnchoredMenu>
    </>
  );
}
