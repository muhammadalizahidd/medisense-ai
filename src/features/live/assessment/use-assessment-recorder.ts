"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RecordingControl, RecordingDto } from "@/lib/live/assess";

/*
 * Records the assessment's voice and sends it to the server in ten-second parts. A part that
 * cannot be sent is kept (in memory and in the browser's own storage) and tried again, so a weak
 * connection loses nothing and the bar can say honestly how much is still waiting.
 */

const SLICE_MS = 10_000;
const DB = "medisense-assessment-audio";

type Saved = { key: string; id: string; seq: number; blob: Blob };

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("parts", { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function keep(part: Saved) {
  const db = await openDb();
  if (!db) return;
  db.transaction("parts", "readwrite").objectStore("parts").put(part);
}

async function drop(key: string) {
  const db = await openDb();
  if (!db) return;
  db.transaction("parts", "readwrite").objectStore("parts").delete(key);
}

async function kept(id: string): Promise<Saved[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const req = db.transaction("parts").objectStore("parts").getAll();
    req.onsuccess = () => resolve((req.result as Saved[]).filter((p) => p.id === id));
    req.onerror = () => resolve([]);
  });
}

const pickMime = () => {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"])
    if (MediaRecorder.isTypeSupported(m)) return m;
  return "";
};

export type RecorderState = "idle" | "recording" | "paused" | "stopped";

export function useAssessmentRecorder({
  id,
  recording,
  onChange,
  endpoint,
}: {
  id: string;
  recording: RecordingDto | null;
  /** The recording route; assessments by default, a session passes its own. */
  endpoint?: string;
  /** Called after the server's recording state changes, so the page can reload. */
  onChange: () => void;
}) {
  const url = endpoint ?? `/api/care/assessments/${id}/recording`;
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const seq = useRef(0);
  const queue = useRef<Saved[]>([]);
  const sending = useRef(false);
  const [local, setLocal] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(recording?.durationSec ?? 0);
  const status = recording?.status ?? null;

  const control = useCallback(
    async (type: RecordingControl) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "The recording could not be changed.");
      }
    },
    [url],
  );

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    let delay = 1500;
    while (queue.current.length) {
      const part = queue.current[0]!;
      try {
        const res = await fetch(url, {
          method: "PUT",
          headers: {
            "content-type": part.blob.type || "audio/webm",
            "x-chunk-seq": String(part.seq),
          },
          body: part.blob,
        });
        // A refusal is final (for example the recording was deleted); network and server trouble,
        // an expired sign-in and a busy server are tried again so no part of the audio is lost.
        const retry = res.status >= 500 || [401, 408, 429].includes(res.status);
        if (!res.ok && !retry) {
          queue.current.shift();
          await drop(part.key);
        } else if (res.ok) {
          queue.current.shift();
          await drop(part.key);
          delay = 1500;
        } else throw new Error("retry");
      } catch {
        await keep(part);
        setWaiting(queue.current.length);
        await new Promise((r) => setTimeout(r, delay));
        delay = Math.min(delay * 2, 20_000);
      }
      setWaiting(queue.current.length);
    }
    sending.current = false;
  }, [url]);

  const enqueue = useCallback(
    (blob: Blob) => {
      const part: Saved = { key: `${id}:${seq.current}`, id, seq: seq.current++, blob };
      queue.current.push(part);
      setWaiting(queue.current.length);
      void keep(part);
      void flush();
    },
    [flush, id],
  );

  // Parts kept from an earlier visit to this page go up again as soon as there is a connection.
  useEffect(() => {
    let live = true;
    void kept(id).then((parts) => {
      if (!live || !parts.length) return;
      queue.current.push(...parts.filter((p) => !queue.current.some((q) => q.key === p.key)));
      setWaiting(queue.current.length);
      void flush();
    });
    return () => {
      live = false;
    };
  }, [id, flush]);

  // The timer counts only while audio is being captured.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the server's figure when it changes
    setElapsed(recording?.durationSec ?? 0);
  }, [recording?.durationSec, status]);
  useEffect(() => {
    if (status !== "recording" || !local) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [status, local]);

  useEffect(() => {
    if (status !== "recording" && status !== "paused") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const release = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    rec.current = null;
    setLocal(false);
  };

  const start = useCallback(async () => {
    setProblem(null);
    setBusy(true);
    try {
      if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia)
        throw new Error("This browser can't record audio.");
      // Ask for the microphone first: if it is blocked, the server never records anything.
      let media: MediaStream;
      try {
        media = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        throw new Error("The microphone is blocked, so this assessment is not being recorded.");
      }
      try {
        await control("start");
      } catch (e) {
        media.getTracks().forEach((t) => t.stop());
        throw e;
      }
      stream.current = media;
      seq.current = 0;
      const mime = pickMime();
      const r = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
      r.ondataavailable = (e) => {
        if (e.data.size) enqueue(e.data);
      };
      r.start(SLICE_MS);
      rec.current = r;
      setLocal(true);
      onChange();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The recording could not start.");
    } finally {
      setBusy(false);
    }
  }, [control, enqueue, onChange]);

  const act = useCallback(
    async (type: "pause" | "resume" | "stop") => {
      setBusy(true);
      setProblem(null);
      try {
        if (type === "pause") rec.current?.pause();
        if (type === "resume") rec.current?.resume();
        if (type === "stop" && rec.current && rec.current.state !== "inactive") {
          // The recorder hands over its last part when it stops; wait for it before closing.
          await new Promise<void>((resolve) => {
            rec.current!.addEventListener("stop", () => resolve(), { once: true });
            rec.current!.stop();
          });
          release();
          for (let i = 0; i < 40 && queue.current.length; i++)
            await new Promise((r) => setTimeout(r, 500));
        }
        await control(type);
        onChange();
      } catch (e) {
        setProblem(e instanceof Error ? e.message : "The recording could not be changed.");
      } finally {
        setBusy(false);
      }
    },
    [control, onChange],
  );

  /** The session ended on the server: hand over the last part and let the upload finish. */
  const finish = useCallback(async () => {
    if (rec.current && rec.current.state !== "inactive") {
      await new Promise<void>((resolve) => {
        rec.current!.addEventListener("stop", () => resolve(), { once: true });
        rec.current!.stop();
      });
    }
    release();
    for (let i = 0; i < 40 && queue.current.length; i++)
      await new Promise((r) => setTimeout(r, 500));
    onChange();
  }, [onChange]);

  return {
    finish,
    status,
    /** True when this browser is the one capturing the audio right now. */
    capturing: local,
    elapsed,
    waiting,
    problem,
    busy,
    start,
    pause: () => act("pause"),
    resume: () => act("resume"),
    stop: () => act("stop"),
  };
}

export type AssessmentRecorder = ReturnType<typeof useAssessmentRecorder>;
