"use client";

import { Mail, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { FlowState, Referral } from "@/lib/admin-flow/types";
import { act } from "./use-flow";

export const waitingToHear = (state: FlowState) =>
  state.referrals.filter((r) => r.stage === "declined" && r.told?.state === "waiting");

/** Declined people with no portal account hear it from an admin, who then ticks them off. */
export function TellThem({ referrals }: { referrals: Referral[] }) {
  if (!referrals.length) return null;
  return (
    <section
      aria-label="Tell them about the decision"
      className="rounded-card border border-watch-dot bg-surface"
    >
      <h2 className="border-b border-border px-5 py-3 text-section font-semibold text-ink-900">
        Tell them it was declined · {referrals.length}
      </h2>
      <ul className="divide-y divide-border">
        {referrals.map((r) => (
          <Item key={r.id} r={r} />
        ))}
      </ul>
    </section>
  );
}

function Item({ r }: { r: Referral }) {
  const [busy, setBusy] = useState(false);
  const contact = r.bookingContact.name ? r.bookingContact : null;
  const phone = contact?.phone || r.form?.phone || r.referrer.phone;
  const email = contact?.email || r.form?.email || r.referrer.email;
  const done = async (how: string) => {
    setBusy(true);
    await act({ type: "referral.told", id: r.id, how });
    setBusy(false);
  };
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5 text-small">
      <div className="min-w-64 flex-1">
        <Link href={`/care/referrals/${r.id}`} className="font-semibold text-ink-900">
          {r.first} {r.last}
        </Link>
        <p className="text-ink-700">{r.declineMessage ?? r.declineReason}</p>
      </div>
      <div className="flex min-w-48 flex-col gap-1 text-ink-700">
        <span>{contact?.name || r.referrer.name}</span>
        {phone && (
          <a href={`tel:${phone}`} className="inline-flex items-center gap-1.5 font-semibold">
            <Phone className="size-3.5" aria-hidden="true" />
            {phone}
          </a>
        )}
        {email && (
          <a href={`mailto:${email}`} className="inline-flex items-center gap-1.5 font-semibold">
            <Mail className="size-3.5" aria-hidden="true" />
            {email}
          </a>
        )}
        {!phone && !email && <span className="text-over">No phone or email recorded</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {["Called", "Texted", "Emailed"].map((how) => (
          <Button key={how} size="sm" disabled={busy} onClick={() => void done(how)}>
            {how}
          </Button>
        ))}
      </div>
    </li>
  );
}
