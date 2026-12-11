"use client";

import { useSyncExternalStore } from "react";
import { api, ApiError } from "./client";

/**
 * Changes waiting to reach the server, kept in this browser so a lost connection or a refresh
 * doesn't lose a tap. Each change shows on screen at once (the caller applies it optimistically);
 * the outbox sends them in the order they were made and keeps trying until the connection is back.
 * A change the server refuses is dropped and reported, so the screen then shows what is saved.
 */
export type OutboxEntry = {
  id: string;
  url: string;
  body: unknown;
  /** Changes with the same key replace each other while unsent: only the latest goes. */
  merge?: string;
  /** Plain words for the change, for "Couldn't save" messages. */
  label: string;
  at: number;
};

type State = {
  entries: OutboxEntry[];
  offline: boolean;
  failed: { label: string; error: string }[];
};

const KEY = "medisense-outbox";
const listeners = new Set<() => void>();
let state: State = { entries: [], offline: false, failed: [] };
let loaded = false;
let sending = false;
let timer: number | undefined;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as OutboxEntry[];
    state = { ...state, entries: Array.isArray(kept) ? kept : [] };
  } catch {
    state = { ...state, entries: [] };
  }
  window.addEventListener("online", () => void pump());
  if (state.entries.length) void pump();
}

function set(next: Partial<State>) {
  state = { ...state, ...next };
  if (typeof window !== "undefined") {
    if (state.entries.length) window.localStorage.setItem(KEY, JSON.stringify(state.entries));
    else window.localStorage.removeItem(KEY);
  }
  listeners.forEach((l) => l());
}

/** No connection, or the server briefly unreachable: keep the change and try again later. */
export const retryable = (e: unknown) =>
  e instanceof ApiError && [0, 502, 503, 504].includes(e.status);

async function pump() {
  if (sending) return;
  sending = true;
  try {
    for (;;) {
      const next = state.entries[0];
      if (!next) break;
      try {
        await api(next.url, { body: next.body });
        set({ entries: state.entries.filter((x) => x.id !== next.id), offline: false });
      } catch (e) {
        if (retryable(e)) {
          set({ offline: true });
          break;
        }
        set({
          entries: state.entries.filter((x) => x.id !== next.id),
          failed: [
            ...state.failed,
            { label: next.label, error: e instanceof Error ? e.message : "" },
          ],
        });
      }
    }
  } finally {
    sending = false;
    if (typeof window !== "undefined") {
      window.clearInterval(timer);
      timer =
        state.offline && state.entries.length
          ? window.setInterval(() => void pump(), 5000)
          : undefined;
    }
  }
}

/**
 * Sends a change now, or queues it behind earlier ones. Resolves with the server's answer when it
 * went straight through, with "queued" when it is waiting for the connection, and rejects when the
 * server refused it (the caller takes its optimistic change back and says why).
 */
export function send<T = Record<string, unknown>>(
  url: string,
  body: unknown,
  o: { label: string; merge?: string },
): Promise<{ queued: false; result: T } | { queued: true }> {
  load();
  // One change at a time, so quick taps reach the server in the order they were made.
  const run = chain.then(() => sendNow<T>(url, body, o));
  chain = run.catch(() => undefined);
  return run;
}

let chain: Promise<unknown> = Promise.resolve();

async function sendNow<T>(
  url: string,
  body: unknown,
  o: { label: string; merge?: string },
): Promise<{ queued: false; result: T } | { queued: true }> {
  const entry: OutboxEntry = {
    id: crypto.randomUUID(),
    url,
    body,
    label: o.label,
    at: Date.now(),
    merge: o.merge,
  };
  if (!state.entries.length && !state.offline) {
    try {
      return { queued: false, result: await api<T>(url, { body }) };
    } catch (e) {
      if (!retryable(e)) throw e;
    }
  }
  const rest = o.merge
    ? state.entries.filter((x) => !(x.url === url && x.merge === o.merge))
    : state.entries;
  set({ entries: [...rest, entry], offline: true });
  void pump();
  return { queued: true };
}

/** Clears the "Couldn't save" list once it has been shown. */
export function clearFailed() {
  set({ failed: [] });
}

function subscribe(l: () => void) {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
}

const empty: State = { entries: [], offline: false, failed: [] };

/** The outbox as React sees it; re-renders when anything is queued, sent or refused. */
export function useOutbox() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => empty,
  );
}

/** The changes still waiting for one record's URL, oldest first. */
export function waitingFor(s: State, url: string | null) {
  return url ? s.entries.filter((x) => x.url === url) : [];
}

function subscribeOnline(l: () => void) {
  window.addEventListener("online", l);
  window.addEventListener("offline", l);
  return () => {
    window.removeEventListener("online", l);
    window.removeEventListener("offline", l);
  };
}

/** Whether the browser has a connection; signing waits for one. */
export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}
