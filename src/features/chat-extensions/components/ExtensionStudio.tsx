"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Plus, Power, Puzzle, SlidersHorizontal, Trash2, Upload } from "lucide-react";
import { apiFetch } from "@/shared/api/http-client";
import { extensionTranslations, type Locale } from "@/lib/i18n/translations";
import { changeExtension, endpoint } from "../api";
import { collection, pluginManifestV2, type Collection, type ExtensionSecretDTO, type Spec } from "../schemas";
import { playbooks } from "../presets/playbooks";
import { starterGallery, pretty, csv, type Entry, type StudioData, type Text } from "../studio";
import { BuildWithAiButton } from "./BuildWithAiButton";
import { newSpec, ScopePicker, SpecEditor } from "./SpecEditor";
import styles from "./Studio.module.css";

export function ExtensionStudio({ locale, children }: { locale: Locale; children?: React.ReactNode }) {
  const t = extensionTranslations[locale];
  const [tab,setTab] = useState<Collection | "secrets">("tools");
  const [data,setData] = useState<StudioData>();
  const [draft,setDraft] = useState<{ spec: Spec; id?: string }>();
  const [selected,setSelected] = useState<string[]>([]);
  const [error,setError] = useState("");
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    try { setData(await apiFetch<StudioData>(endpoint)); }
    catch (err) { setError(String(err)); }
  },[]);
  useEffect(() => { void load(); },[load]);
  async function act(path: string, body?: unknown, method = "POST") {
    setError("");
    setStatus("");
    setBusy(true);
    try {
      const response = await changeExtension<{ count?: number }>(path,body,method);
      setStatus(response.count === undefined ? t.savedMsg : t.synced + " · " + response.count);
      setDraft(undefined);
      await load();
      return true;
    } catch (err) { setError(String(err)); return false; }
    finally { setBusy(false); }
  }
  if (!data) return error ? <button onClick={load}>{error} · {t.reload}</button> : <span aria-busy>…</span>;
  const prefs = data.preferences;
  const patch = (change: object) => act("", { ...prefs, ...change }, "PATCH");
  const bundle = () => {
    const entries = Object.fromEntries((["tools","commands","skills","hooks"] as const).map(k => [
      k, data[k].filter(r => selected.includes(r.id)).map(r => r.spec),
    ]));
    const parsed = pluginManifestV2.safeParse({ id: "bundle-" + Date.now(), name: t.plugins,
      version: "1.0.0", schemaVersion: 2, ...entries });
    if (!parsed.success) return setError(t.invalid);
    setDraft({ spec: parsed.data });
  };
  const install = async (file: File) => {
    setError("");
    setStatus("");
    try {
      const spec = pluginManifestV2.parse(JSON.parse(await file.text()));
      const existing = data.plugins.find(p => p.id === spec.id);
      setDraft({ id: existing?.id, spec });
    } catch (err) { setError(t.invalid + " · " + String(err).slice(0,220)); }
  };
  const toggle = (entry: Entry) => {
    if (!entry.enabled && (entry.tier !== "safe" || tab === "plugins" || tab === "hooks")) {
      setDraft(entry);
      return;
    }
    void act("/" + tab,{ id: entry.id, spec: entry.spec, enabled: !entry.enabled },"PATCH");
  };
  const remove = (id: string) => {
    if (window.confirm(t.confirmDelete)) void act("/" + tab + "?id=" + encodeURIComponent(id), undefined, "DELETE");
  };
  return <section className={styles.studio} aria-label={t.studio}>
    <header className={styles.row}>
      <Puzzle size={19}/><h3 className="mr-auto text-base font-semibold">{t.studio}</h3>
      <BuildWithAiButton enabled={prefs.metaTools} t={t} tab={t[tab]}/>
    </header>
    <details>
      <summary><SlidersHorizontal className="inline" size={14}/> {t.settings}</summary>
      <fieldset className="mt-2" disabled={busy}>
        {(["metaTools","autoApproveSafe","enableCli"] as const).map((key,i) =>
          <label key={key}><input type="checkbox" checked={prefs[key]}
            disabled={key === "enableCli" && !data.cliAvailable} onChange={e => patch({ [key]: e.target.checked })}/>
            {" "}{[t.meta,t.auto,t.cli][i]}</label>)}
        <small>{data.cliAvailable ? t.settingsNote : t.unavailable}</small>
        <label>{t.allowlist}<input key={prefs.commands.join()} defaultValue={prefs.commands.join(", ")}
          onBlur={e => { const commands = csv(e.target.value); if (commands.join() !== prefs.commands.join()) void patch({ commands }); }}/></label>
        <label>{t.folder}<select value={prefs.folder} onChange={e => patch({ folder: e.target.value })}>
          <option value="data">PAGEWISE_DATA_DIR/plugins/</option><option value="project">.pagewise/plugins/</option>
        </select></label>
      </fieldset>
    </details>
    <nav className={styles.row}>
      {[...collection.options, "secrets" as const].map(k =>
        <button key={k} aria-pressed={k === tab} onClick={() => {
          setTab(k); setDraft(undefined); setError(""); setStatus("");
        }}>{t[k]} <small>{data[k].length}</small></button>)}
    </nav>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {tab === "secrets" ? <Secrets data={data} t={t} remove={remove} save={body => act("/secrets",body)}/> :
      draft ? <SpecEditor key={draft.id ?? "new"} initial={draft.spec} data={data} collection={tab} editing={!!draft.id}
        locale={locale} save={(spec,enabled) => { if (!busy) void act("/" + tab,{ id: draft.id, spec, enabled },draft.id ? "PATCH" : "POST"); }}
        cancel={() => setDraft(undefined)}/> : <>
        <div className={styles.row}>
          <button data-primary onClick={() => setDraft({ spec: newSpec(tab,t) })}><Plus size={15}/>{t.add}</button>
          {tab === "plugins" && <>
            <button type="button" onClick={() => fileInput.current?.click()}><Upload size={15}/>{t.upload}</button>
            <input ref={fileInput} hidden type="file" accept=".json" onChange={e => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) void install(file);
            }}/>
            <button disabled={!selected.length} onClick={bundle}>{t.bundle} ({selected.length})</button>
            <small className="basis-full">{t.selectItems}</small>
          </>}
        </div>
        {!data[tab].length && tab !== "plugins" && <p className="rounded-xl border border-dashed border-current/20 p-5">{t.empty}</p>}
        {data[tab].map(entry => <article key={entry.id}>
          <div className={styles.row}>
            {tab !== "plugins" && <input type="checkbox" aria-label={t.bundle + " " + entry.spec.name} checked={selected.includes(entry.id)}
              onChange={e => setSelected(e.target.checked ? [...selected,entry.id] : selected.filter(id => id !== entry.id))}/>}
            <strong className="mr-auto">{entry.spec.name}</strong>
            <small>{"kind" in entry.spec ? entry.spec.kind : "event" in entry.spec ? entry.spec.event : t[tab]} · {t[entry.tier]} · {t[entry.spec.scope]}</small>
          </div>
          <span>{entry.spec.description}</span>
          <div className={styles.row}>
            <button aria-pressed={entry.enabled} disabled={busy} onClick={() => toggle(entry)}><Power size={13}/>{entry.enabled ? t.on : t.off}</button>
            <button onClick={() => setDraft(entry)}>{t.edit}</button>
            {tab === "plugins" && <a download={entry.id + ".pagewise.json"}
              href={"data:application/json;charset=utf-8," + encodeURIComponent(pretty(entry.spec))}><Download className="inline" size={14}/> {t.download}</a>}
            <button className="ml-auto" title={t.remove} onClick={() => remove(entry.id)}><Trash2 size={14}/></button>
          </div>
        </article>)}
        {tab === "plugins" && <>
          <strong>{t.playbooks}</strong>
          <div className={styles.grid}>{playbooks(locale).map(spec => {
            const installed = data.plugins.some(r => r.id === spec.id);
            return <article key={spec.id}>
              <strong>{spec.name}</strong><p>{spec.description}</p>
              <details><summary>{t.review}</summary>
                {spec.commands.map(c => <p key={c.slug}><b>/{c.slug}</b> · {c.description}</p>)}
              </details>
              <button data-playbook={spec.id} disabled={installed || busy}
                onClick={() => act("/plugins", { spec, enabled: true })}>
                {installed ? t.installed : t.install}
              </button>
            </article>;
          })}</div>
          <strong>{t.gallery}</strong>
          <div className={styles.grid}>{starterGallery(locale).map(spec => {
            const installed = data.plugins.some(r => r.id === spec.id);
            return <article key={spec.id}>
              <strong>{spec.name}</strong><p>{spec.description}</p>
              <details><summary>{t.review}</summary><pre>{pretty(spec)}</pre></details>
              <button disabled={installed || busy} onClick={() => act("/plugins", { spec, enabled: false })}>
                {installed ? t.installed : t.install}</button>
            </article>;
          })}</div>
          <div className={styles.row}>
            <button disabled={!data.cliAvailable || busy} onClick={() => act("/sync",{ direction: "import" })}>{t.syncIn}</button>
            <button disabled={!data.cliAvailable || busy} onClick={() => window.confirm(t.confirmSync) && act("/sync",{ direction: "export" })}>{t.syncOut}</button>
            <small>{t.syncHint}</small>
          </div>
          <details><summary>{t.legacy}</summary>{children}</details>
        </>}
      </>}
  </section>;
}

function Secrets({ data,t,remove,save }: { data: StudioData; t: Text; remove: (id: string) => void;
  save: (body: unknown) => Promise<boolean> }) {
  const blank = { key: "", scope: "global" as const, description: "", allowedDomains: [], id: "", hasValue: false };
  const [entry,setEntry] = useState<ExtensionSecretDTO>(blank);
  const [value,setValue] = useState("");
  const [domains,setDomains] = useState("");
  function reset(item: ExtensionSecretDTO = blank) {
    setEntry(item); setValue(""); setDomains(item.allowedDomains.join(", "));
  }
  return <>
    <fieldset>
      <small>{t.mask}</small>
      <ScopePicker data={data} value={entry} change={patch => setEntry({ ...entry,...patch })} t={t}/>
      <label>{t.key}<input autoComplete="off" value={entry.key} onChange={e => setEntry({ ...entry, key: e.target.value })}/></label>
      <label>{t.domains}<input placeholder="api.example.com" value={domains} onChange={e => setDomains(e.target.value)}/></label>
      <label>{t.description}<input value={entry.description} onChange={e => setEntry({ ...entry, description: e.target.value })}/></label>
      <label>{t.value}<input autoComplete="new-password" type="password" value={value} onChange={e => setValue(e.target.value)}/></label>
      <button data-primary disabled={!value || !entry.key || !domains} onClick={async () => {
        const { key,description,scope,projectId,assistantId } = entry;
        if (await save({ key,description,scope,projectId,assistantId,allowedDomains: csv(domains),value })) reset();
      }}>{entry.id ? t.rotate : t.save}</button>
    </fieldset>
    {data.secrets.map(item => <article key={item.id}>
      <strong>{item.key} · ••••••••</strong><small>{t[item.scope]} · {item.allowedDomains.join(", ")}</small>
      <div className={styles.row}><button onClick={() => reset(item)}>{t.rotate}</button><button onClick={() => remove(item.id)}>{t.remove}</button></div>
    </article>)}
  </>;
}
