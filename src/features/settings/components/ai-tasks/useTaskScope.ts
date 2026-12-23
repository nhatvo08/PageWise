import { useState, useEffect, useRef } from "react";
import { apiFetch } from "@/shared/api/http-client";
import { parseAiTaskRouting, type AiTaskRoutingMap } from "../../ai-routing-types";
import { parsePromptTemplateOverrides, type PromptTemplateOverridesMap } from "../../prompt-template-types";
import type { AiTaskRoutingSectionProps } from "../AiTaskRoutingSection";
import type { SaveIndicatorState } from "../../types";
import type { Scope } from "./shared";

interface Target {
  id: string;
  title?: string;
  name?: string;
}
interface Local {
  routing: AiTaskRoutingMap;
  templates: PromptTemplateOverridesMap;
}
const empty: Local = { routing: {}, templates: {} };
function combine({ routing, templates }: Local) {
  const result = { ...routing };
  for (const [id, promptTemplate] of Object.entries(templates)) result[id] = { promptTemplate, ...routing[id] };
  return result;
}

export function useTaskScope({ appSettings, onUpdate, saveStatus }: AiTaskRoutingSectionProps) {
  const [scope, setScope] = useState<Scope>("global");
  const [targetId, setTargetId] = useState("");
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [targets, setTargets] = useState<Target[]>([]);
  const [local, setLocal] = useState<Local>(empty);
  const [loaded, setLoaded] = useState("");
  const [status, setStatus] = useState<SaveIndicatorState>("idle");
  const [error, setError] = useState("");
  const pending = useRef(Promise.resolve());
  const identity = scope + ":" + targetId;
  const global = scope === "global";
  const ready = global || (!!targetId && identity === loaded);
  const inherited = combine({
    routing: appSettings.aiTaskRouting,
    templates: appSettings.promptTemplateOverrides,
  });
  const routing = global ? inherited : combine(local);
  const selectScope = (next: Scope) => {
    setScope(next);
    setLoadingTargets(next !== "global");
    setTargets([]);
    setTargetId("");
    setLoaded("");
    setError("");
    setStatus("idle");
  };
  useEffect(() => {
    if (scope === "global") return;
    const controller = new AbortController();
    const { signal } = controller;
    apiFetch<Record<string, Target[]>>("/api/" + scope + "s", { signal })
      .then((data) => {
        if (signal.aborted) return;
        const rows = data[scope + "s"] ?? [];
        setLoadingTargets(false);
        setTargets(rows);
        setTargetId(rows[0]?.id ?? "");
      })
      .catch((e) => {
        if (!signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [scope]);
  useEffect(() => {
    if (scope === "global" || !targetId) return;
    const controller = new AbortController();
    const { signal } = controller;
    apiFetch<{ overrides: Record<string, string> }>(
      "/api/settings/overrides?" + new URLSearchParams({ scope, scopeId: targetId }),
      { signal },
    )
      .then(({ overrides }) => {
        if (signal.aborted) return;
        setLocal({
          routing: parseAiTaskRouting(overrides.aiTaskRouting),
          templates: parsePromptTemplateOverrides(overrides.promptTemplateOverrides),
        });
        setLoaded(identity);
        setStatus("idle");
        setError("");
      })
      .catch((e) => {
        if (!signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [scope, targetId, identity]);

  function save(next: AiTaskRoutingMap) {
    if (!ready) return;
    // Keep the legacy map until an edited task replaces or clears its prompt.
    const legacy = global ? appSettings.promptTemplateOverrides : local.templates;
    const templates = { ...legacy };
    const map: AiTaskRoutingMap = {};
    for (const id of Object.keys(legacy)) if (next[id]?.promptTemplate !== legacy[id]) delete templates[id];
    for (const [id, entry] of Object.entries(next)) {
      const clean = Object.fromEntries(Object.entries(entry ?? {}).filter(([, v]) => v !== undefined));
      if (templates[id]) delete clean.promptTemplate;
      if (Object.keys(clean).length) map[id] = clean;
    }
    const changed = Object.keys(templates).length !== Object.keys(legacy).length;
    if (global) {
      onUpdate({ aiTaskRouting: map, ...(changed ? { promptTemplateOverrides: templates } : {}) });
      return;
    }
    setLocal({ routing: map, templates });
    setError("");
    setStatus("saving");
    const persist = async (key: string, obj: object) => {
      const value = JSON.stringify(obj);
      await apiFetch("/api/settings/overrides", {
        method: value === "{}" ? "DELETE" : "PUT",
        body: { scope, scopeId: targetId, key, value },
      });
    };
    const job = pending.current.then(async () => {
      await persist("aiTaskRouting", map);
      if (changed) await persist("promptTemplateOverrides", templates);
    });
    pending.current = job.catch(() => {});
    const current = pending.current;
    job
      .then(() => {
        if (pending.current === current) {
          setStatus("saved");
          setError("");
        }
      })
      .catch((e) => {
        if (pending.current !== current) return;
        setStatus("error");
        setError(e.message);
      });
  }
  return {
    scope,
    selectScope,
    targetId,
    setTargetId,
    targets,
    loadingTargets,
    ready,
    identity,
    error,
    routing,
    inherited: global ? {} : inherited,
    save,
    status: global ? saveStatus : status,
  };
}
