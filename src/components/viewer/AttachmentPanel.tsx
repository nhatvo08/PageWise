"use client";
import { useState, useEffect } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { apiFetch } from "@/shared/api/http-client";
import type { DocumentViewerProps } from "./DocumentViewer";
export type AttachmentProps = Pick<
  DocumentViewerProps,
  "document" | "currentUnit" | "onNavigate" | "navigationRequest" | "onAskTutor"
>;
export function AttachmentPanel({
  document: doc,
  onAskTutor,
  children,
}: { children?: (text: string) => React.ReactNode } & Pick<AttachmentProps, "document" | "onAskTutor">) {
  const { t } = useApp();
  const generic = doc.fileType === "file";
  const [text, setText] = useState((generic ? doc.sections[0]?.notes : doc.sections[0]?.content) || "");
  const [state, setState] = useState(doc.ocrStatus);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setState(doc.ocrStatus);
    setText((generic ? doc.sections[0]?.notes : doc.sections[0]?.content) || "");
  }, [doc, generic]);
  const base = "/api/documents/" + doc.id;
  useEffect(() => {
    if (state !== "processing") return;
    let attempts = 0;
    const timer = setInterval(async () => {
      if (++attempts > 170) clearInterval(timer);
      try {
        const { document: d } = await apiFetch<{ document: typeof doc }>(base);
        setState(d.ocrStatus);
        if (d.ocrStatus === "done") {
          setText(d.sections[0]?.content || "");
          window.dispatchEvent(new Event("pw-indexed"));
        }
      } catch {
        clearInterval(timer);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [base, state]);
  async function save(value?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<{ text: string }>(base + "/extract", { method: "POST", body: { text: value } });
      setText(result.text);
      setState("done");
      window.dispatchEvent(new Event("pw-indexed"));
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="flex flex-wrap gap-2">
        {!generic && (
          <button
            className="rounded-lg bg-[var(--accent)] px-3 py-2 text-[var(--accent-foreground)] disabled:opacity-50"
            disabled={busy || state === "processing"}
            onClick={() => save()}
          >
            {busy || state === "processing" ? t("uvProcess") : doc.fileType === "image" ? t("uvExtract") : t("uvSpeech")}
          </button>
        )}
        {onAskTutor && (
          <button
            className="rounded-lg bg-[var(--bg-secondary)] px-3 py-2 disabled:opacity-50"
            disabled={!text}
            onClick={() => onAskTutor(t("uvAsk") + " · " + doc.title + "\n" + text.slice(0, 2400), 1)}
          >
            {t("uvAsk")}
          </button>
        )}
        <a className="underline" href={base + "/file"} download={doc.fileName}>
          {t("uvDown")}
        </a>
      </div>
      {(error || state === "failed") && <p role="alert">{error || t("uvFail")}</p>}
      {children ? children(text) : <p className="whitespace-pre-wrap break-words">{text}</p>}
      <details open={generic || undefined}>
        <summary className="cursor-pointer">{t("uvEdit")}</summary>
        <form
          key={text}
          onSubmit={(e) => {
            e.preventDefault();
            void save(String(new FormData(e.currentTarget).get("text")));
          }}
        >
          <textarea name="text" required defaultValue={text} className="my-2 w-full rounded-lg border p-2" rows={6} />
          <button disabled={busy} className="rounded-lg bg-[var(--bg-secondary)] px-3 py-2 disabled:opacity-50">
            {t("uvSave")}
          </button>
        </form>
      </details>
    </div>
  );
}
