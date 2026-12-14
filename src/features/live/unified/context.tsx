"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { AssessDto } from "@/lib/live/assess";
import { blankItem } from "@/lib/live/assess-items";
import { api, ApiError } from "@/lib/live/client";
import type { Answer, ItemPatch, OtFlow, OtPatch, ReviewGoal } from "@/lib/live/ot-flow";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";
import type { Spot } from "./flat-questions";

export type TabId =
  | "scenario"
  | "assess"
  | "notes"
  | "findings"
  | "report"
  | "plan"
  | "sessions"
  | "progress"
  | "remarks";

export type ReviewEdit = {
  outcome?: string;
  comments?: string;
  confirm?: boolean;
  rescore?: { goalId: string; p?: number | null; s?: number | null };
  goal?: { goalId: string } & Partial<ReviewGoal>;
};

type Ctx = {
  a: AssessDto;
  f: OtFlow;
  /** The report is signed: the assessment half is read-only. */
  locked: boolean;
  patch: (p: OtPatch) => void;
  answer: (id: string, value: Answer | null) => void;
  /** Saves part of one activity's result. */
  item: (id: string, p: ItemPatch) => void;
  /** Waits for background saves, before an action that reads the saved flow. */
  flush: () => Promise<void>;
  /** Posts an assessment action and reloads; returns whether it worked. */
  act: (body: unknown, ok?: string) => Promise<boolean>;
  /** Posts a plan action and reloads the plan. */
  planAct: (body: unknown, ok?: string) => Promise<Record<string, unknown> | null>;
  plan: PlanFullDto | null;
  planLoading: boolean;
  sessions: PlanSessionRow[];
  reloadPlan: () => void;
  reload: () => void;
  go: (tab: TabId, anchor?: string) => void;
  /** The area and row open in the Assess step. */
  spot: Spot;
  setSpot: (s: Spot) => void;
  /** Plan & goals shows the plan as a document instead of the plan itself. */
  planReport: boolean;
  setPlanReport: (on: boolean) => void;
  /** The review as it shows on screen: the saved one with this screen's latest changes on top. */
  review: OtFlow["review"];
  editReview: (change: ReviewEdit) => void;
  /** Review & reports shows the review as a document instead of its fields. */
  reviewReport: boolean;
  setReviewReport: (on: boolean) => void;
  /** Where one session opens: this address, then its id. */
  sessionBase: string;
};

const UnifiedContext = createContext<Ctx | null>(null);

export function useUnified() {
  const c = useContext(UnifiedContext);
  if (!c) throw new Error("useUnified outside the unified workspace");
  return c;
}

export const UnifiedProvider = UnifiedContext.Provider;

type Op =
  | { key: string; kind: "patch"; p: OtPatch; saved: boolean }
  | { key: string; kind: "answer"; id: string; value: Answer | null; saved: boolean }
  | { key: string; kind: "item"; id: string; p: ItemPatch; saved: boolean };

const applyOp = (f: OtFlow, op: Op): OtFlow => {
  if (op.kind === "patch") return { ...f, ...op.p };
  if (op.kind === "item")
    return { ...f, items: { ...f.items, [op.id]: { ...blankItem, ...f.items[op.id], ...op.p } } };
  const answers = { ...f.answers };
  if (op.value === null) delete answers[op.id];
  else answers[op.id] = op.value;
  return { ...f, answers };
};

/** The server's copy already holds what this tap set, so the screen no longer needs it. */
const reflected = (server: OtFlow, op: Op) =>
  JSON.stringify(applyOp(server, op)) === JSON.stringify(server);

const bodyOf = (op: Op) =>
  op.kind === "patch"
    ? { type: "ot", patch: op.p }
    : op.kind === "item"
      ? { type: "ot-item", id: op.id, patch: op.p }
      : { type: "ot-answer", id: op.id, value: op.value };

/** No connection, or the server was briefly unreachable: keep the tap and send it again later. */
const retryable = (e: unknown) =>
  e instanceof ApiError &&
  (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504);

/**
 * The flow as the therapist sees it: every tap shows at once and stays shown. Taps are sent in
 * order in the background. Without a connection they wait (kept in this browser, so a refresh
 * doesn't lose them) and go as soon as the connection is back. A tap leaves the overlay only
 * once the server's copy holds it, so a reload never flashes the old answer.
 */
export function useFlowState(a: AssessDto, url: string) {
  const storeKey = `ot-pending:${url}`;
  const [ops, setOps] = useState<Op[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const kept = JSON.parse(window.localStorage.getItem(storeKey) ?? "[]") as Op[];
      return kept.map((o) => ({ ...o, saved: false }));
    } catch {
      return [];
    }
  });
  const [offline, setOffline] = useState(false);
  const server = a.ot as OtFlow;
  // The queue's own copy, so the sender reads the latest taps without waiting for a render.
  const opsRef = useRef(ops);
  const sending = useRef(false);
  const waiters = useRef<(() => void)[]>([]);

  // Unsent taps survive a refresh; saved ones don't need to.
  useEffect(() => {
    const unsent = ops.filter((o) => !o.saved);
    if (unsent.length) window.localStorage.setItem(storeKey, JSON.stringify(unsent));
    else window.localStorage.removeItem(storeKey);
  }, [ops, storeKey]);

  // Saved taps drop out once the server's copy shows them.
  useEffect(() => {
    const left = opsRef.current.filter((o) => !(o.saved && reflected(server, o)));
    if (left.length === opsRef.current.length) return;
    opsRef.current = left;
    setOps(left);
  }, [server]);

  const pump = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      for (;;) {
        const next = opsRef.current.find((o) => !o.saved);
        if (!next) break;
        try {
          await api(url, { body: bodyOf(next) });
          setOffline(false);
          opsRef.current = opsRef.current.map((o) =>
            o.key === next.key ? { ...o, saved: true } : o,
          );
          setOps(opsRef.current);
        } catch (e) {
          if (retryable(e)) {
            setOffline(true);
            break;
          }
          toast("Couldn't save that", {
            tone: "error",
            detail: e instanceof Error ? e.message : "",
          });
          // A refused change is taken back, so the screen shows what is really saved.
          opsRef.current = opsRef.current.filter((o) => o.key !== next.key);
          setOps(opsRef.current);
        }
      }
    } finally {
      sending.current = false;
      if (!opsRef.current.some((o) => !o.saved)) {
        waiters.current.forEach((w) => w());
        waiters.current = [];
      }
    }
  }, [url]);

  // Send what is waiting when the connection comes back, and keep trying while it is down.
  useEffect(() => {
    const go = () => void pump();
    window.addEventListener("online", go);
    const timer = offline ? window.setInterval(go, 5000) : undefined;
    if (ops.some((o) => !o.saved)) go();
    return () => {
      window.removeEventListener("online", go);
      if (timer) window.clearInterval(timer);
    };
  }, [pump, offline, ops]);

  const push = useCallback(
    (op: Op) => {
      opsRef.current = [...opsRef.current, op];
      setOps(opsRef.current);
      void pump();
    },
    [pump],
  );

  const patch = useCallback(
    (p: OtPatch) => push({ key: crypto.randomUUID(), kind: "patch", p, saved: false }),
    [push],
  );

  const answer = useCallback(
    (id: string, value: Answer | null) =>
      push({ key: crypto.randomUUID(), kind: "answer", id, value, saved: false }),
    [push],
  );

  const item = useCallback(
    (id: string, p: ItemPatch) =>
      push({ key: crypto.randomUUID(), kind: "item", id, p, saved: false }),
    [push],
  );

  const flush = useCallback(async () => {
    if (!opsRef.current.some((o) => !o.saved)) return;
    if (offline)
      throw new Error(
        "You're offline. Your changes are kept and will save once you're back online.",
      );
    await new Promise<void>((resolve) => {
      waiters.current.push(resolve);
      void pump();
    });
  }, [offline, pump]);

  const f = ops.reduce(applyOp, server);
  const unsaved = ops.filter((o) => !o.saved).length;
  return { f, patch, answer, item, flush, offline, unsaved };
}
