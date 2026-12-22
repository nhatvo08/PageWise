"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SaveState = "idle" | "saving" | "saved" | "error";
const pending = new Map<string, Promise<void>>();

// A tab can reopen while its previous editor is still flushing a PATCH.
export function enqueueVaultWrite(key: string, write: () => Promise<void>) {
  const previous = pending.get(key);
  const task = previous ? previous.then(write, write) : write();
  pending.set(key, task);
  const clear = () => {
    if (pending.get(key) === task) pending.delete(key);
  };
  void task.then(clear, clear);
  return task;
}

interface Options {
  key: string;
  delay: number;
  disabled: () => boolean;
  optimistic: () => void;
  save: (leaving: boolean) => Promise<void>;
}

// Editors are keyed by entity id in VaultWorkspace. Capture each snapshot
// at submission, before waiting for any earlier write on the same entity.
export function useVaultAutosave(options: Options) {
  const current = useRef(options);
  current.current = options;
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [tick, setTick] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const version = useRef(0);
  const saved = useRef(0);
  const submitted = useRef(0);
  const mounted = useRef(true);
  const dirty = useCallback(() => version.current !== saved.current, []);
  const triggerSave = useCallback(() => {
    if (current.current.disabled()) return;
    version.current++;
    setTick(version.current);
    setSaveState("saving");
  }, []);

  const persist = useCallback(async (leaving = false) => {
    const { disabled, key, save } = current.current;
    const target = version.current;
    if (disabled() || !dirty() || submitted.current === target) return;
    clearTimeout(timer.current);
    submitted.current = target;
    setSaveState("saving");
    try {
      await enqueueVaultWrite(key, () => save(leaving));
      saved.current = target;
      if (version.current === target) setSaveState("saved");
    } catch {
      if (submitted.current === target) submitted.current = 0;
      if (version.current === target) {
        setSaveState("error");
        if (!mounted.current) window.dispatchEvent(new Event("pw-vault-write-failed"));
      }
    }
  }, [dirty]);

  useEffect(() => {
    if (!tick) return;
    timer.current = setTimeout(() => void persist(), options.delay);
    return () => clearTimeout(timer.current);
  }, [tick, persist, options.delay]);

  useEffect(() => {
    mounted.current = true;
    const flush = () => { void persist(true); };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty() && !current.current.disabled()) {
        flush();
        event.preventDefault();
        event.returnValue = true;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", warn);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", warn);
      if (!dirty() || current.current.disabled()) return;
      current.current.optimistic();
      flush();
    };
  }, [dirty, persist]);

  return { saveState, triggerSave, persist, dirty };
}
