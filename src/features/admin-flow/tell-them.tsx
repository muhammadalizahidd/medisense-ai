"use client";

import { ChevronDown, Mail, Phone } from "lucide-react";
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
    <details className="group rounded-card border border-border bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2 text-small [&::-webkit-details-marker]:hidden">
        <Phone className="size-4 flex-none text-watch" aria-hidden="true" />
        <span className="font-semibold text-ink-900">
          {referrals.length} {referrals.length === 1 ? "person" : "people"} to tell they were
          declined
        </span>
        <span className="hidden truncate text-ink-500 sm:block">
          {referrals.map((r) => `${r.first} ${r.last}`).join(", ")}
        </span>
        <ChevronDown
          className="ml-auto size-4 flex-none text-ink-500 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <ul className="max-h-72 divide-y divide-border overflow-y-auto border-t border-border">
        {referrals.map((r) => (
          <Item key={r.id} r={r} />
        ))}
      </ul>
    </details>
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
        <Link href={`/care/intake?who=${r.id}`} className="font-semibold text-ink-900">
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
