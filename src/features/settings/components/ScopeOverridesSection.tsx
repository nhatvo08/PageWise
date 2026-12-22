"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Layers, Loader2, RotateCcw, Save } from "lucide-react";
import { settingsRegistry, type ResolvedSetting } from "@/core";

interface ScopeTargetOption {
  id: string;
  label: string;
}

const SOURCE_BADGE: Record<
  ResolvedSetting["source"],
  { labelVi: string; labelEn: string; bg: string; fg: string }
> = {
  default: { labelVi: "Mặc định", labelEn: "Default", bg: "var(--bg-secondary)", fg: "var(--text-muted)" },
  global: { labelVi: "Global", labelEn: "Global", bg: "var(--bg-secondary)", fg: "var(--text-secondary)" },
  course: { labelVi: "Course", labelEn: "Course", bg: "rgba(59,130,246,0.14)", fg: "#3b82f6" },
  document: { labelVi: "Document", labelEn: "Document", bg: "var(--accent-soft)", fg: "var(--accent)" },
};

export interface ScopeOverridesSectionProps {
  locale: "vi" | "en";
}

export function ScopeOverridesSection({ locale }: ScopeOverridesSectionProps) {
  const isVi = locale === "vi";
  const [scope, setScope] = useState<"course" | "document">("course");
  const [targets, setTargets] = useState<ScopeTargetOption[]>([]);
  const [targetId, setTargetId] = useState("");
  const [resolved, setResolved] = useState<Record<string, ResolvedSetting<string>>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const overridableDefs = useMemo(
    () => settingsRegistry.filter((def) => def.scopes.includes(scope)),
    [scope]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setTargets([]);
    setTargetId("");
    setError(null);
    const endpoint = scope === "course" ? "/api/courses" : "/api/documents";
    fetch(endpoint)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        if (cancelled) return;
        const rows = (scope === "course" ? data.courses : data.documents) ?? [];
        const opts: ScopeTargetOption[] = rows.map(
          (row: { id: string; title?: string; name?: string }) => ({
            id: row.id,
            label: row.title || row.name || row.id,
          })
        );
        setTargets(opts);
        if (opts.length > 0) setTargetId(opts[0].id);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load targets");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scope]);

  const loadResolved = useCallback(async () => {
    if (!targetId) {
      setResolved({});
      return;
    }
    setLoading(true);
    try {
      const qs =
        scope === "course"
          ? `courseId=${encodeURIComponent(targetId)}`
          : `documentId=${encodeURIComponent(targetId)}`;
      const res = await fetch(`/api/settings/resolved?${qs}`);
      if (!res.ok) throw new Error("Failed to resolve settings");
      const data = (await res.json()) as {
        resolved: Record<string, ResolvedSetting<string>>;
      };
      setResolved(data.resolved ?? {});
      const nextDrafts: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.resolved ?? {})) {
        nextDrafts[k] = v.value;
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load resolved settings");
    } finally {
      setLoading(false);
    }
  }, [scope, targetId]);

  useEffect(() => {
    void loadResolved();
  }, [loadResolved]);

  const handleSave = async (key: string) => {
    if (!targetId) return;
    setBusyKey(key);
    setError(null);
    try {
      const res = await fetch("/api/settings/overrides", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          scopeId: targetId,
          key,
          value: drafts[key] ?? "",
        }),
      });
      if (!res.ok) throw new Error("Failed to save override");
      await loadResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save override");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemove = async (key: string) => {
    if (!targetId) return;
    setBusyKey(key);
    setError(null);
    try {
      const res = await fetch("/api/settings/overrides", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, scopeId: targetId, key }),
      });
      if (!res.ok) throw new Error("Failed to remove override");
      await loadResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove override");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-4"
      style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
    >
      <div className="flex items-start gap-2.5">
        <Layers className="h-5 w-5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
        <div>
          <h2 className="text-base font-semibold">
            {isVi ? "Ghi đè đa tầng (Course / Document Overrides)" : "Layered Overrides (Course / Document)"}
          </h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
            {isVi
              ? "Thứ tự ưu tiên: Default → Global → Course → Document. Xóa ghi đè để tự động kế thừa lại từ tầng trên."
              : "Precedence: Default → Global → Course → Document. Remove an override to inherit from the parent layer."}
          </p>
        </div>
      </div>

      {/* Scope & Target Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2.5">
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as "course" | "document")}
          className="rounded-lg border px-3 py-2 text-xs font-medium outline-none"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="course">{isVi ? "Phạm vi: Course" : "Scope: Course"}</option>
          <option value="document">{isVi ? "Phạm vi: Document" : "Scope: Document"}</option>
        </select>

        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          disabled={targets.length === 0}
          className="rounded-lg border px-3 py-2 text-xs outline-none disabled:opacity-50"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          {targets.length === 0 ? (
            <option value="">
              {isVi ? "Chưa có mục nào trong phạm vi này" : "No items found in this scope"}
            </option>
          ) : (
            targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))
          )}
        </select>
      </div>

      {error && (
        <div
          className="rounded-lg border px-3 py-2 text-xs"
          style={{ backgroundColor: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isVi ? "Đang tải cấu hình kế thừa..." : "Loading resolved settings..."}</span>
        </div>
      ) : !targetId ? (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi ? "Chọn một Course hoặc Tài liệu để xem và ghi đè cài đặt." : "Select a Course or Document to inspect and override settings."}
        </p>
      ) : (
        <div className="space-y-2">
          {overridableDefs.map((def) => {
            const entry = resolved[def.id];
            const source = entry?.source ?? "default";
            const badge = SOURCE_BADGE[source];
            const isOverriddenHere = source === scope;
            const busy = busyKey === def.id;

            return (
              <div
                key={def.id}
                className="rounded-lg border p-3 space-y-2"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: isOverriddenHere ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-xs font-semibold">
                      {isVi ? def.labelVi : def.labelEn}
                    </span>
                    <code className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-muted)" }}>
                      {def.id}
                    </code>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{ backgroundColor: badge.bg, color: badge.fg }}
                    >
                      {isVi ? badge.labelVi : badge.labelEn}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isOverriddenHere && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemove(def.id)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
                        style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{isVi ? "Kế thừa" : "Inherit"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSave(def.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-40"
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      <Save className="h-3 w-3" />
                      <span>{isVi ? "Ghi đè" : "Override"}</span>
                    </button>
                  </div>
                </div>

                {def.valueType === "enum" && def.enumOptions ? (
                  <select
                    value={drafts[def.id] ?? ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [def.id]: e.target.value }))}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                  >
                    {def.enumOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {isVi ? opt.labelVi : opt.labelEn}
                      </option>
                    ))}
                  </select>
                ) : def.valueType === "boolean" ? (
                  <select
                    value={drafts[def.id] ?? "false"}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [def.id]: e.target.value }))}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                  >
                    <option value="true">true</option>
                    <option value="false">false</option>
                  </select>
                ) : (
                  <input
                    value={drafts[def.id] ?? ""}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [def.id]: e.target.value }))}
                    className="w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs outline-none"
                    style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
