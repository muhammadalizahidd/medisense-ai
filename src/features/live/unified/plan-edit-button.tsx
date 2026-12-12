"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { inputClass } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { PlanFullDto } from "@/lib/live/tplan";
import { useUnified } from "./context";
import { isRevisable } from "./plan-bits";

/**
 * Edits a signed plan from wherever it is shown. A signature is never changed afterwards, so this
 * opens a new draft version, which takes over once it is signed.
 */
export function EditPlanButton({ p, soft = false }: { p: PlanFullDto; soft?: boolean }) {
  const { planAct, reload, go, setPlanReport } = useUnified();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!isRevisable(p)) return null;
  return (
    <>
      <Button variant={soft ? "soft" : "primary"} onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden="true" /> Edit treatment plan
      </Button>
      {open && (
        <ConfirmDialog
          title="Edit the treatment plan?"
          confirmLabel="Start editing"
          busy={busy}
          onClose={() => setOpen(false)}
          onConfirm={async () => {
            if (reason.trim().length < 5) {
              toast("Say why the plan is changing", {
                tone: "error",
                detail: "A few words is enough.",
              });
              return;
            }
            setBusy(true);
            const r = await planAct(
              { type: "revise", reason: reason.trim() },
              `Version ${p.version + 1} is ready to edit`,
            );
            setBusy(false);
            if (!r) return;
            setOpen(false);
            setPlanReport(false);
            reload();
            go("plan");
          }}
        >
          <p className="text-small text-ink-700">
            This opens version {p.version + 1} with everything filled in, ready to change and sign
            again. Version {p.version} stays current until then, and stays on record after.
          </p>
          <label className="mt-3 block text-small font-semibold text-ink-900">
            Why is it changing?
            <input
              className={cn(inputClass, "mt-1 font-normal")}
              value={reason}
              maxLength={600}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example: new goal after the review"
            />
          </label>
        </ConfirmDialog>
      )}
    </>
  );
}
