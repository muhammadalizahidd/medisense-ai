"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { clearFailed, send, useOutbox, waitingFor, type OutboxEntry } from "@/lib/live/outbox";

type Held = { id: string; body: unknown; done: boolean };

/**
 * One record (a plan, a session) as the therapist sees it: the server's copy with every change
 * they made applied straight away. A change is sent at once or, without a connection, waits in
 * the outbox and goes when the connection is back. Each change stays applied until the server's
 * fresh copy holds it, so nothing flickers back while it travels.
 */
export function useQueued<T>(
  url: string | null,
  server: T | null,
  apply: (t: T, body: unknown) => T,
  reload: () => void,
) {
  const box = useOutbox();
  const waiting = useMemo(() => waitingFor(box, url), [box, url]);
  const [held, setHeld] = useState<Held[]>([]);

  // A change that has just left the outbox is held until the reload it triggers comes back.
  const prev = useRef<OutboxEntry[]>([]);
  useEffect(() => {
    const gone = prev.current.filter((p) => !waiting.some((w) => w.id === p.id));
    prev.current = waiting;
    if (!gone.length) return;
    setHeld((h) => [...h, ...gone.map((g) => ({ id: g.id, body: g.body, done: true }))]);
    reload();
  }, [waiting, reload]);

  // The server's copy now holds the sent changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fresh copy replaces the held changes
    setHeld((h) => (h.some((x) => x.done) ? h.filter((x) => !x.done) : h));
  }, [server]);

  const view = useMemo(() => {
    if (!server) return null;
    const bodies = [
      ...held.filter((x) => x.done).map((x) => x.body),
      ...waiting.map((x) => x.body),
      ...held.filter((x) => !x.done).map((x) => x.body),
    ];
    return bodies.reduce<T>(apply, server);
  }, [server, held, waiting, apply]);

  /**
   * Shows the change and sends it. Resolves with the server's answer, `{ queued: true }` while it
   * waits offline, or null when the server refused it (the change is taken back and the reason
   * shown).
   */
  const run = useCallback(
    async <R = Record<string, unknown>>(
      body: unknown,
      o: { label: string; ok?: string; merge?: string },
    ): Promise<R | { queued: true } | null> => {
      if (!url) return null;
      const id = crypto.randomUUID();
      setHeld((h) => [...h, { id, body, done: false }]);
      try {
        const r = await send<R>(url, body, { label: o.label, merge: o.merge });
        if (r.queued) {
          // The outbox shows it now; it leaves this list so it isn't applied twice.
          setHeld((h) => h.filter((x) => x.id !== id));
          return { queued: true };
        }
        if (o.ok) toast(o.ok, { tone: "success" });
        setHeld((h) => h.map((x) => (x.id === id ? { ...x, done: true } : x)));
        reload();
        return r.result;
      } catch (e) {
        setHeld((h) => h.filter((x) => x.id !== id));
        toast(`Couldn't save: ${o.label.toLowerCase()}`, {
          tone: "error",
          detail: e instanceof Error ? e.message : "",
        });
        reload();
        return null;
      }
    },
    [url, reload],
  );

  return { view, run, waiting: waiting.length, offline: box.offline };
}

export const isQueued = (r: unknown): r is { queued: true } =>
  typeof r === "object" && r !== null && "queued" in r && r.queued === true;

/** Reports changes the server refused after waiting offline, once each. */
export function useOutboxFailures() {
  const box = useOutbox();
  useEffect(() => {
    if (!box.failed.length) return;
    for (const f of box.failed)
      toast(`Couldn't save: ${f.label.toLowerCase()}`, { tone: "error", detail: f.error });
    clearFailed();
  }, [box.failed]);
  return box;
}
