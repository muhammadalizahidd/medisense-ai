"use client";

import { ClipboardList } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useResource } from "@/lib/live/client";
import { pendingSummary, type IntakeSettingsDto } from "@/lib/live/intake";
import type { ClientDetailDto } from "@/lib/live/types";
import { ClinicalReviewPanel } from "./clinical-review-panel";
import { CompleteIntakeSheet } from "./pending-intake";

/**
 * On the clinical record: what intake still has to finish for this patient, and the clinical
 * review of a reported risk. Shows nothing for people who can't see the patient's intake, and
 * nothing once intake is complete.
 */
export function RecordIntakeActions({ clientId }: { clientId: string }) {
  const { data, reload } = useResource<{ client: ClientDetailDto }>(
    `/api/care/clients/${clientId}`,
    (e) => e.type === "care" && (!e.payload.clientId || e.payload.clientId === clientId),
  );
  const [open, setOpen] = useState(false);
  const rules = useResource<IntakeSettingsDto>(open ? "/api/care/intake/settings" : null);
  const client = data?.client;
  if (!client) return null;
  const pending = client.intakePending;
  return (
    <div className="flex flex-col gap-3">
      <ClinicalReviewPanel client={client} onChanged={reload} />
      {pending.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-small font-semibold text-ink-900">
              Intake: {pending.length} to complete
            </span>
            <span className="block text-caption text-ink-500">{pendingSummary(pending)}</span>
          </span>
          <Button size="sm" onClick={() => setOpen(true)}>
            <ClipboardList className="size-4" aria-hidden="true" />
            Complete intake
          </Button>
        </div>
      )}
      {open && rules.data && (
        <CompleteIntakeSheet
          patient={{ clientId: client.id, name: client.name, pending }}
          canClinical={rules.data.canClinical}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            reload();
          }}
        />
      )}
    </div>
  );
}
