"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/live/client";
import { servicesRules } from "@/lib/live/intake";
import type { ReferralSupportInput } from "@/lib/live/referral";
import { SupportPicker } from "../support-picker";

/**
 * More services for a patient already on the books. Each one becomes a request waiting for a
 * therapist; nothing is booked or allotted until someone does that on the care board.
 */
export function AddServiceSheet({
  clientId,
  name,
  onClose,
  onDone,
}: {
  clientId: string;
  name: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [services, setServices] = useState<ReferralSupportInput[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issues = servicesRules(services);
  const errorFor = (path: string) => {
    if (!tried) return undefined;
    const key = path.replace("supports.", "services.");
    return issues.find((i) => i.path.map(String).join(".") === key)?.message;
  };

  async function save() {
    setTried(true);
    setError(null);
    if (!services.length) {
      setError("Choose at least one service.");
      return;
    }
    if (issues.length) return;
    setBusy(true);
    try {
      const r = await api<{ added: number; supports: string[] }>(
        `/api/care/patients/${clientId}/services`,
        { body: { services } },
      );
      toast(r.added === 1 ? "Service request added" : `${r.added} service requests added`, {
        tone: "success",
        detail: r.supports.join(", "),
      });
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={`Add a service for ${name}`}
      description="Each service becomes a request a therapist can be allotted to. Nothing is booked here."
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Adding…" : "Add service"}
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <SupportPicker value={services} onChange={setServices} errorFor={errorFor} fixedOnly />
        {error && (
          <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
