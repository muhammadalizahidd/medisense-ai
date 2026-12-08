"use client";

import { FileText, ScanText } from "lucide-react";
import { useState } from "react";
import { PenNib } from "@/components/ai/provenance";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field, Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/live/client";
import type { ReferralInput } from "@/lib/live/referral";
import { sampleReferralEmail } from "@/lib/live/referral-extract";

/** Where the reader leaves a referral for the intake form to open with. */
export const FILL_KEY = "medisense-intake-fill";
const sources = ["Email", "Phone call", "Letter or fax", "GP referral", "Other"] as const;

type Result = { form: ReferralInput; filled: number; missing: string[]; source: string };
/**
 * Paste or dictate a referral as it arrived; AI reads it into the live referral form. Nothing is
 * created here: the form opens with the draft, and staff check every step and submit it.
 */
export function AiReferralSheet({ onClose }: { onClose: () => void }) {
  const [source, setSource] = useState<(typeof sources)[number]>("Email");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function read() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Result>("/api/care/referrals/extract", { body: { source, text } });
      try {
        window.sessionStorage.setItem(FILL_KEY, JSON.stringify(r.form));
      } catch {
        // Storage can be blocked; the form then opens empty and staff type it in.
      }
      // A full load, so the form reads the new draft even if it's already open.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load re-reads the draft even when the form is already open
      window.location.assign("/care?add=referral&from=ai");
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI couldn't read the referral. Try again.");
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="New referral"
      size="lg"
      fluid
      description="Paste or dictate the referral as you received it. AI fills in the referral form, and you check every step before anything is created."
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" disabled={busy || text.trim().length < 40} onClick={read}>
            <ScanText className="size-4" aria-hidden="true" />
            {busy ? "Reading the referral…" : "Read referral with AI"}
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Where it came from">
          <Select
            value={source}
            onChange={(e) => setSource(e.target.value as (typeof sources)[number])}
          >
            {sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="Referral text" hint="The email, letter or your call notes, as they are.">
          <textarea
            aria-label="Referral text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            placeholder="Paste the referral here, or dictate it."
            className="w-full resize-y rounded-(--radius-field) border border-border-strong bg-surface px-3 py-2.5 text-small text-ink-900 outline-none placeholder:text-ink-400 focus:border-accent focus:shadow-focus"
          />
        </Field>
        {!text && (
          <button
            type="button"
            onClick={() => setText(sampleReferralEmail)}
            className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-small font-semibold text-accent"
          >
            <FileText className="size-4" aria-hidden="true" />
            Use sample referral
          </button>
        )}
        {busy && (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-card border border-dashed border-draft-rule bg-draft p-4"
          >
            <span className="flex items-center gap-2 text-small font-semibold text-ink-900">
              <PenNib className="size-4 text-accent" />
              Reading the referral…
            </span>
            <span className="h-2.5 w-4/5 animate-pulse rounded-tag bg-sunken" />
            <span className="h-2.5 w-3/5 animate-pulse rounded-tag bg-sunken" />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
            {error}
          </p>
        )}
        <ul className="flex flex-col gap-1.5 rounded-card bg-sunken p-3 text-caption text-ink-700">
          <li>AI copies only what the referral says. Anything missing is left blank and listed.</li>
          <li>Consent and the referrer&apos;s authority are never ticked for you.</li>
          <li>The referral goes through intake review, triage and funding like any other.</li>
        </ul>
      </div>
    </Sheet>
  );
}
