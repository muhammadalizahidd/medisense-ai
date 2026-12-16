"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api, useResource } from "@/lib/live/client";
import type { MyPatientRow } from "@/lib/live/my-patients";
import type { ClientDetailDto } from "@/lib/live/types";

/** Choose a patient, then the service to assess; the assessment opens ready to set up. */
export function NewAssessment({
  patients,
  me,
  onClose,
}: {
  patients: MyPatientRow[];
  me: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const detail = useResource<ClientDetailDto>(clientId ? `/api/care/patients/${clientId}` : null);
  const needs = (detail.data?.needs ?? []).filter(
    (n) => n.status === "assigned" && (!me || n.therapistName === me),
  );
  async function start(needId: string) {
    setBusy(needId);
    try {
      const r = await api<{ id: string }>("/api/care/assessments", {
        body: { clientId, needId, kind: "Initial" },
      });
      router.push(`/therapist/assessments/${r.id}`);
    } catch (e) {
      toast("Couldn't start the assessment", {
        tone: "error",
        detail: e instanceof Error ? e.message : "Try again.",
      });
      setBusy(null);
    }
  }
  return (
    <Sheet
      title="New assessment"
      description="Choose a patient, then the service to assess."
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-small font-semibold text-ink-900">
          Patient
          <Select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            aria-label="Patient"
          >
            <option value="">Choose a patient</option>
            {[...patients]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.mrnShort}
                </option>
              ))}
          </Select>
        </label>
        {clientId && detail.loading && <p className="text-small text-ink-500">Loading services…</p>}
        {clientId && !detail.loading && needs.length === 0 && (
          <p className="rounded-card border border-dashed border-border-strong px-4 py-6 text-small text-ink-700">
            This patient has no service assigned to you, so there is nothing to assess.
          </p>
        )}
        {needs.map((n) => (
          <div
            key={n.id}
            className="flex items-center justify-between gap-3 rounded-card border border-border px-4 py-3"
          >
            <div className="min-w-0">
              <p className="text-small font-semibold text-ink-900">{n.support}</p>
              <p className="text-caption text-ink-500">{n.discipline}</p>
            </div>
            <Button
              variant="primary"
              size="sm"
              loading={busy === n.id}
              onClick={() => void start(n.id)}
            >
              Start assessment
            </Button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
