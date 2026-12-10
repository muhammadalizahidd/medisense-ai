"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { AssessDto } from "@/lib/live/assess";
import { api } from "@/lib/live/client";
import type { Answer, OtFlow, OtPatch } from "@/lib/live/ot-flow";
import type { PlanFullDto, PlanSessionRow } from "@/lib/live/tplan";

export type TabId =
  | "checkin"
  | "scenario"
  | "assess"
  | "findings"
  | "report"
  | "plan"
  | "sessions"
  | "progress"
  | "remarks";

type Ctx = {
  a: AssessDto;
  f: OtFlow;
  /** The report is signed: the assessment half is read-only. */
  locked: boolean;
  patch: (p: OtPatch) => void;
  answer: (id: string, value: Answer | null) => void;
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
};

const UnifiedContext = createContext<Ctx | null>(null);

export function useUnified() {
  const c = useContext(UnifiedContext);
  if (!c) throw new Error("useUnified outside the unified workspace");
  return c;
}

export const UnifiedProvider = UnifiedContext.Provider;

/**
 * The flow as the therapist sees it: their latest taps on top of the server's copy, saved in
 * order in the background. A fresh copy from the server replaces the overlay.
 */
export function useFlowState(a: AssessDto, url: string) {
  const [overlay, setOverlay] = useState<{ base: string; flow: OtFlow } | null>(null);
  const base = a.updatedAt;
  const server = a.ot as OtFlow;
  const f = overlay && overlay.base === base ? overlay.flow : server;
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const send = useCallback(
    (body: unknown) => {
      queue.current = queue.current
        .then(() => api(url, { body }))
        .catch((e: unknown) => {
          toast("Couldn't save that", {
            tone: "error",
            detail: e instanceof Error ? e.message : "",
          });
          // Drop the overlay so the screen shows what was really saved.
          setOverlay(null);
        });
    },
    [url],
  );

  const patch = useCallback(
    (p: OtPatch) => {
      setOverlay((o) => ({
        base,
        flow: { ...(o && o.base === base ? o.flow : server), ...p },
      }));
      send({ type: "ot", patch: p });
    },
    [base, server, send],
  );

  const answer = useCallback(
    (id: string, value: Answer | null) => {
      setOverlay((o) => {
        const cur = o && o.base === base ? o.flow : server;
        const answers = { ...cur.answers };
        if (value === null) delete answers[id];
        else answers[id] = value;
        return { base, flow: { ...cur, answers } };
      });
      send({ type: "ot-answer", id, value });
    },
    [base, server, send],
  );

  const flush = useCallback(async () => {
    await queue.current;
  }, []);

  return { f, patch, answer, flush };
}
