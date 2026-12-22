"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileUp, Plus, Puzzle, Trash2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { ApiClientError } from "@/shared/api/http-client";
import { fetchChatPlugins, saveChatPlugin, setPluginEnabled, uninstallPlugin } from "../plugins/api";
import {
  chatPluginManifest, MAX_PLUGIN_BYTES, pluginToolName,
  type ChatPluginManifest, type InstalledChatPlugin,
} from "../plugins/manifest";

const button = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-50";
const primary = button + " bg-[var(--accent)] text-white hover:opacity-90 hover:bg-[var(--accent)]";
const card = "rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4 space-y-3";
const muted = "text-[var(--text-muted)] text-xs leading-relaxed";

function example(locale: Locale) {
  const t = translations[locale];
  return {
    schemaVersion: 1, id: "study", version: "1.0.0", name: t.pluginExample,
    description: t.pluginExampleDesc, surfaces: ["standalone", "reader"],
    tools: [{
      kind: "lookup", name: "glossary", description: t.pluginLookup,
      entries: [
        { key: "FSRS", value: "Free Spaced Repetition Scheduler" },
        { key: "RAG", value: "Retrieval-Augmented Generation" },
      ],
    }],
    skills: [{
      slug: "tutor", name: t.pluginSkill, description: t.pluginSkillDesc,
      instructionsMarkdown: t.pluginInstructions, references: [],
    }],
    commands: [{
      slug: "quiz", name: t.pluginCommand, description: t.pluginCommandDesc,
      promptTemplate: t.pluginPrompt, skill: "tutor",
    }],
  } satisfies ChatPluginManifest;
}

function download(manifest: ChatPluginManifest) {
  const link = document.createElement("a");
  const pretty = JSON.stringify(manifest, null, 2);
  const json = new Blob([pretty]).size <= MAX_PLUGIN_BYTES ? pretty : JSON.stringify(manifest);
  link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  link.download = manifest.id + ".pagewise.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function Contents({ manifest, locale }: { manifest: ChatPluginManifest; locale: Locale }) {
  const t = translations[locale];
  const rows = [
    { title: t.pluginTools, names: manifest.tools.map((spec) => pluginToolName(manifest.id, spec)) },
    { title: t.pluginSkills, names: manifest.skills.map((s) => "/" + manifest.id + "-" + s.slug) },
    { title: t.pluginCommands, names: manifest.commands.map((c) => "/" + manifest.id + "-" + c.slug) },
  ];
  return (
    <div className="space-y-1.5 text-xs">
      <p className={muted}>{manifest.surfaces.map((s) => s === "reader" ? t.pluginReader : t.pluginChat).join(" · ")}</p>
      {rows.filter((row) => row.names.length).map((row) => (
        <div key={row.title} className="flex flex-wrap items-center gap-1.5">
          <span className="min-w-16">{row.title}</span>
          {row.names.map((item) => (
            <code key={item} className="break-all rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent)]">{item}</code>
          ))}
        </div>
      ))}
    </div>
  );
}

export function ChatPluginsPanel({ locale }: { locale: Locale }) {
  const t = translations[locale];
  const picker = useRef<HTMLInputElement>(null);
  const [plugins, setPlugins] = useState<InstalledChatPlugin[] | null>(null);
  const [draft, setDraft] = useState<{ json: string; id?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let disposed = false;
    fetchChatPlugins().then((data) => {
      if (!disposed) setPlugins(data.plugins);
    }).catch(() => {
      if (!disposed) setError(t.pluginFailed);
    });
    return () => { disposed = true; };
  }, [t]);

  async function change(action?: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action?.();
      setDraft(null);
      setPlugins((await fetchChatPlugins()).plugins);
    } catch (err) {
      const messages: Record<string, string> = {
        duplicate_plugin: t.pluginDuplicate, skill_conflict: t.pluginSkillConflict, mcp_conflict: t.pluginMcpConflict,
      };
      setError(err instanceof ApiClientError ? messages[err.code ?? ""] ?? err.message : t.pluginFailed);
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File) {
    if (file.size > MAX_PLUGIN_BYTES) return setError(t.pluginTooLarge);
    setError("");
    try {
      setDraft({ json: await file.text() });
    } catch {
      setError(t.pluginInvalid);
    }
  }

  let preview: ChatPluginManifest | undefined;
  let invalid = "";
  if (draft) {
    try {
      const parsed = chatPluginManifest.safeParse(JSON.parse(draft.json));
      if (!parsed.success) {
        const first = parsed.error.issues[0];
        invalid = [first.path.join("."), first.message].filter(Boolean).join(" · ");
      } else if (draft.id && parsed.data.id !== draft.id) {
        invalid = t.pluginImmutable;
      } else preview = parsed.data;
    } catch {
      invalid = t.pluginInvalid;
    }
  }

  return (
    <section className="space-y-3 text-sm" aria-label={t.pluginTitle}>
      <div className="flex flex-wrap items-center gap-2">
        <Puzzle size={16} className="text-[var(--accent)]" />
        <h3 className="mr-auto font-semibold">{t.pluginTitle} {plugins && `(${plugins.length})`}</h3>
        {!draft && <>
          <input hidden type="file" accept=".json,application/json" ref={picker} onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importFile(file);
          }} />
          <button type="button" disabled={busy} className={button} onClick={() => picker.current?.click()}>
            <FileUp size={14} />{t.pluginImport}
          </button>
          <button type="button" disabled={busy} className={primary} onClick={() => {
            setError("");
            setDraft({ json: JSON.stringify(example(locale), null, 2) });
          }}><Plus size={14} />{t.pluginNew}</button>
        </>}
      </div>
      {error && <div role="alert" className="break-words text-xs text-red-500">{error}
        {!plugins && <button type="button" className={button} onClick={() => void change()}>{t.pluginRetry}</button>}
      </div>}
      {draft ? (
        <div className={card}>
          <p className={muted}>{t.pluginSafety}</p>
          <textarea value={draft.json} aria-label={t.pluginEdit} spellCheck={false} disabled={busy}
            className="block min-h-60 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 font-mono text-xs leading-relaxed"
            onChange={(e) => { setError(""); setDraft({ ...draft, json: e.target.value }); }} />
          {invalid && <p role="alert" className="break-all text-xs text-red-500">{invalid}</p>}
          {preview && <Contents manifest={preview} locale={locale} />}
          <div className="flex justify-end gap-2">
            <button type="button" className={button} disabled={busy} onClick={() => { setDraft(null); setError(""); }}>{t.pluginCancel}</button>
            <button type="button" className={primary} disabled={!preview || busy} onClick={() => {
              if (preview) void change(() => saveChatPlugin(preview, draft.id));
            }}>{draft.id ? t.pluginSave : t.pluginInstall}</button>
          </div>
        </div>
      ) : <>
        {!plugins && !error && <p role="status">{t.pluginLoading}</p>}
        {plugins?.length === 0 && <p className={card}>{t.pluginEmpty}</p>}
        {plugins?.map(({ manifest, enabled }) => (
          <article key={manifest.id} className={card}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 break-words">
                <h4 className="font-semibold">{manifest.name} <span className={muted}>v{manifest.version}</span></h4>
                <p className={muted}>{manifest.description}</p>
              </div>
              <button type="button" role="switch" aria-checked={enabled} aria-label={manifest.name} disabled={busy}
                className={button + " shrink-0 bg-[var(--bg-secondary)] aria-checked:bg-[var(--accent-soft)] aria-checked:text-[var(--accent)]"}
                onClick={() => void change(() => setPluginEnabled(manifest.id, !enabled))}>
                <span className="h-2 w-2 rounded-full bg-current" />{enabled ? t.pluginOn : t.pluginOff}
              </button>
            </div>
            <Contents manifest={manifest} locale={locale} />
            <div className="flex flex-wrap items-center gap-1 border-t border-[var(--border-subtle)] pt-2">
              <button type="button" className={button} disabled={busy} onClick={() => {
                setError("");
                setDraft({ id: manifest.id, json: JSON.stringify(manifest, null, 2) });
              }}>{t.pluginEdit}</button>
              <button type="button" className={button} onClick={() => download(manifest)}><Download size={13} />{t.pluginExport}</button>
              <button type="button" className={button + " ml-auto text-red-500"} disabled={busy} onClick={() => {
                if (window.confirm(t.pluginConfirm)) void change(() => uninstallPlugin(manifest.id));
              }}><Trash2 size={13} />{t.pluginRemove}</button>
            </div>
          </article>
        ))}
        <p className={muted}>{t.pluginHint}</p>
      </>}
    </section>
  );
}
