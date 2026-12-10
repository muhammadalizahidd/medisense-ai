"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

/**
 * Saves a value a moment after the person stops changing it, and once more if they leave before
 * the moment is up, so moving between steps never drops the last edit. `saved` is what the server
 * already holds: nothing is sent while the two match.
 */
export function useAutosave<T>({
  value,
  saved,
  save,
  enabled = true,
  delay = 700,
}: {
  value: T;
  saved: T;
  save: (value: T) => Promise<unknown>;
  enabled?: boolean;
  delay?: number;
}) {
  const latest = useRef({ value, saved, save, enabled });
  // Kept current after each render so the leave-time save sees the latest values.
  useEffect(() => {
    latest.current = { value, saved, save, enabled };
  });
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);

  useEffect(() => {
    if (!enabled || !dirty) return;
    const t = setTimeout(() => void latest.current.save(latest.current.value), delay);
    return () => clearTimeout(t);
  }, [value, dirty, enabled, delay]);

  useEffect(
    () => () => {
      const c = latest.current;
      if (c.enabled && JSON.stringify(c.value) !== JSON.stringify(c.saved)) void c.save(c.value);
    },
    [],
  );
}

/**
 * State that survives a refresh: what is typed into a form that has not been added yet is kept in
 * this browser, per key, so nothing is wiped by reloading the page.
 */
export function usePersistedState<T>(
  key: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // A blocked or full store just means the draft is not kept.
    }
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignored: see above.
    }
  }, [key, value]);
  return [value, setValue];
}
