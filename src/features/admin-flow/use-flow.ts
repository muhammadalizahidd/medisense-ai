"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "@/components/ui/toast";
import type { Actor, FlowAction } from "@/lib/admin-flow/actions";
import { rollForward } from "@/lib/admin-flow/roll";
import { leadOf } from "@/lib/admin-flow/derive";
import type { FlowState } from "@/lib/admin-flow/types";
import { api } from "@/lib/live/client";
import type { LoginAsk, LoginResult } from "@/lib/live/family-rules";

type View = { state: FlowState; actor: Actor & { patientId?: string } };
/** What an action answers with; inviting someone also returns their temporary password once. */
export type Answer = View & {
  message: string;
  invite?: { email: string; temporaryPassword: string };
  /** After accepting: how the new patient signs in. A password is in here once, never again. */
  login?: LoginResult;
  /** The referral a decision was made on, including one just created. */
  referralId?: string;
  /** Nothing was saved: the email is somebody's already and a person has to say whose. */
  ask?: LoginAsk;
};
type Store = { view: View | null; error: string | null };

let store: Store = { view: null, error: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let inflight: Promise<void> | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

async function refresh() {
  if (inflight) return inflight;
  const rev = store.view ? (store.view.state.rev ?? 0) : undefined;
  inflight = api<View | { unchanged: true }>(
    rev === undefined ? "/api/care/flow" : `/api/care/flow?since=${rev}`,
  )
    .then((answer) => {
      const view = "unchanged" in answer ? store.view : answer;
      if (!view) return;
      // Time moves on a page left open: visits start, and at midnight today becomes yesterday.
      store = { view: { ...view, state: rollForward(view.state) }, error: null };
    })
    .catch((error: unknown) => {
      store = { ...store, error: error instanceof Error ? error.message : "Couldn't load this." };
    })
    .finally(() => {
      inflight = null;
      emit();
    });
  return inflight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    if (!store.view) void refresh();
    // Other roles change the same workflow: the therapist accepts, the family picks a time.
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const idle = () => () => {};
const snapshot = () => store;
// React needs the same object on every server read, or it re-renders forever.
const EMPTY: Store = { view: null, error: null };
const serverSnapshot = () => EMPTY;

/** Sends one action; the answer replaces the shared state and the message shows as a toast. */
export async function act(
  action: FlowAction,
  options: { quiet?: boolean } = {},
): Promise<Answer | false> {
  try {
    const result = await api<Answer>("/api/care/flow", {
      method: "POST",
      body: action,
    });
    store = { view: { state: result.state, actor: result.actor }, error: null };
    emit();
    if (!options.quiet && result.message) toast(result.message);
    return result;
  } catch (error) {
    toast(error instanceof Error ? error.message : "That didn't work", { tone: "error" });
    return false;
  }
}

/** The workflow state, shared by every screen on the page. */
export function useFlow(enabled = true) {
  const current = useSyncExternalStore(enabled ? subscribe : idle, snapshot, serverSnapshot);
  const reload = useCallback(() => void refresh(), []);
  return {
    state: current.view?.state ?? null,
    actor: current.view?.actor ?? null,
    error: current.error,
    reload,
  };
}

/** The clinical lead's name, for a sentence deep in a screen that has no state of its own. */
export function useLead() {
  const { state } = useFlow();
  return state ? leadOf(state) : "The clinical lead";
}

/** A value from the URL's query string, read after hydration. */
export function useQueryParam(name: string) {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setValue(new URLSearchParams(window.location.search).get(name));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [name]);
  return value;
}

/** Puts a value in the URL without a navigation, so a selection survives a refresh. */
export function setQueryParam(name: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(name);
  else url.searchParams.set(name, value);
  window.history.replaceState(null, "", url);
}
