"use client";

import { ArrowLeft, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import { planPaper } from "@/lib/live/plan-paper";
import type { PlanFullDto } from "@/lib/live/tplan";
import { Tick, UCard, note } from "./bits";
import { useUnified } from "./context";
import { isDraft } from "./plan-bits";
import { EditPlanButton } from "./plan-edit-button";
import { PlanEditor } from "./plan-editor";
import { PlanPaperView } from "./plan-paper-view";
import { PlanPdfLink, PlanSummary } from "./plan-summary";
import { usePlanDraft } from "./use-plan-draft";

export function PlanTab() {
  const { a, plan, planLoading, planReport, reload, go } = useUnified();
  const [busy, setBusy] = useState(false);
  if (!a.signed)
    return (
      <p className={note}>
        Sign the assessment report first. The treatment plan builds on its findings.{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-accent hover:underline"
          onClick={() => go("report", "rp-sign")}
        >
          Go to the report
        </button>
      </p>
    );
  if (a.planId && (planLoading || !plan))
    return (
      <div className="h-64 animate-pulse rounded-card bg-sunken" aria-label="Loading the plan" />
    );
  if (!plan)
    return (
      <UCard
        title="Start the treatment plan"
        sub="A draft plan, built from this assessment. Nothing is active until you and the patient agree it and you sign."
      >
        <Button
          variant="primary"
          // A signed report is locked (canEdit is false), but its therapist still starts the plan.
          disabled={busy || !(a.canEdit || a.canReopen)}
          onClick={async () => {
            setBusy(true);
            try {
              await api("/api/care/plans", { body: { clientId: a.clientId, needId: a.needId } });
              toast("Draft plan started");
              reload();
            } catch (e) {
              toast("Couldn't start the plan", {
                tone: "error",
                detail: e instanceof Error ? e.message : "",
              });
            }
            setBusy(false);
          }}
        >
          <Plus className="size-4" aria-hidden="true" /> Start the plan
        </Button>
      </UCard>
    );
  if (planReport) return <PlanReport p={plan} />;
  return isDraft(plan) ? <PlanEditor key={plan.id} p={plan} /> : <PlanSummary p={plan} />;
}

/** The plan as a document, with the way back, the PDF and signing over it. */
function PlanReport({ p }: { p: PlanFullDto }) {
  const { setPlanReport } = useUnified();
  return (
    <div className="flex flex-col gap-3.5">
      <div className="mx-auto flex w-full max-w-230 flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
        <Button variant="soft" onClick={() => setPlanReport(false)}>
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to plan
        </Button>
        <h2 className="min-w-48 flex-1 text-section font-bold text-ink-900">
          Preview · looks exactly like the PDF
        </h2>
        <PlanPdfLink p={p} />
        {isDraft(p) ? <SignAndSend p={p} /> : <EditPlanButton p={p} />}
      </div>
      <PlanPaperView paper={planPaper(p)} />
    </div>
  );
}

/** Signs the plan, then shares its goals. Who receives it is shown and confirmed first. */
function SignAndSend({ p }: { p: PlanFullDto }) {
  const { planAct } = useUnified();
  const draft = usePlanDraft(p);
  const [asking, setAsking] = useState(false);
  const everyone = p.contacts.length ? p.contacts : ["Participant"];
  const [recipients, setRecipients] = useState<string[]>(["Participant"]);
  const name = (x: string) => (x === "Participant" ? `${draft.first} (patient app)` : x);
  return (
    <>
      <Button variant="primary" disabled={!draft.canSign} onClick={() => setAsking(true)}>
        {draft.signing ? "Signing…" : "Sign & send"}
      </Button>
      {asking && (
        <ConfirmDialog
          title="Sign and send the plan?"
          confirmLabel="Sign & send"
          onClose={() => setAsking(false)}
          onConfirm={async () => {
            setAsking(false);
            if (!(await draft.sign())) return;
            if (recipients.length)
              await planAct(
                { type: "share", recipients, goalIds: draft.live.map((g) => g.id) },
                "Plan shared",
              );
          }}
        >
          <p className="mb-2 text-small text-ink-700">
            Signing books the sessions. The goals are then shared with:
          </p>
          <div className="flex flex-col gap-1">
            {everyone.map((x) => (
              <Tick
                key={x}
                on={recipients.includes(x)}
                onChange={(on) =>
                  setRecipients((list) => (on ? [...list, x] : list.filter((y) => y !== x)))
                }
              >
                {name(x)}
              </Tick>
            ))}
          </div>
        </ConfirmDialog>
      )}
    </>
  );
}
