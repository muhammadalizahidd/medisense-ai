"use client";

import { Check, CheckCircle2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { planTypes, submitterRoles } from "@/lib/live/catalogue";
import { api, useToday } from "@/lib/live/client";
import { birthDate } from "@/lib/live/time";
import {
  reasonCodes,
  reasonLabel,
  safetyAlertLabel,
  safetyAlerts,
  urgencies,
  urgencyLabel,
} from "@/lib/live/intake";
import {
  blankIntakeForm,
  formFunding,
  formFundingLabel,
  formSettingLabel,
  intakeTherapies,
  quickSuburbs,
  therapyLabel,
  type IntakeForm,
} from "@/lib/live/intake-form";
import {
  patientReferralErrors,
  type NdisDetails,
  type PatientReferrer,
} from "@/lib/live/patient-referral";
import { careRequestErrors, type CareRequestStart } from "@/lib/live/care-request";
import { familyRelationships } from "@/lib/live/family-rules";
import type { KnownPatient } from "@/lib/live/referral";
import { DateField, TextArea, TextField, Tick } from "../form-bits";
import { Group } from "./form-parts";

type Sent = {
  id: string;
  reference: string;
  /** Only for someone without an account, who follows the referral with it. */
  appCode?: string;
  appEmail?: string;
};

const settings = ["home", "telehealth"] as const;
const relationships = submitterRoles.filter((r) => r !== "Participant");

/**
 * Refer a new patient from the patient app. It asks what the intake form asks, without a visit,
 * plus who is referring. The referral stays linked to them, and admin review accepts it.
 *
 * With `start` it is a request from someone's own account instead: therapy for themselves, or care
 * for a family member, opened with what is already known.
 */
export function ReferPatientForm({
  embedded = false,
  known = null,
  start = null,
}: {
  embedded?: boolean;
  known?: KnownPatient | null;
  start?: CareRequestStart | null;
}) {
  const self = start?.kind === "self";
  const family = start?.kind === "family";
  const [relationship, setRelationship] = useState(start?.relationship ?? "Parent or guardian");
  const [risk, setRisk] = useState(start?.risk ?? "");
  const today = useToday() ?? "";
  const [referrer, setReferrer] = useState<PatientReferrer>({
    role: "Parent or guardian",
    name: known ? `${known.firstName} ${known.lastName}`.trim() : "",
    phone: known?.phone ?? "",
    email: known?.email ?? "",
    organisation: "",
  });
  const [f, setF] = useState<IntakeForm>(() => start?.request.form ?? blankIntakeForm());
  const [ndis, setNdis] = useState<NdisDetails>(
    () => start?.request.ndis ?? { number: "", planType: "", planEndDate: "" },
  );
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);

  const up = (patch: Partial<IntakeForm>) => setF((c) => ({ ...c, ...patch }));
  const request = { referrer: start?.request.referrer ?? referrer, form: f, ndis };
  const asked = start && {
    for: start.kind,
    previousId: start.previousId,
    relationship,
    risk,
    request,
  };
  const errors = asked
    ? careRequestErrors(asked, start.request.referrer, today, new Date())
    : patientReferralErrors(request, today, new Date());
  const err = (key: string) => (tried ? errors[key] : undefined);
  const errorCount = Object.keys(errors).length;

  async function send() {
    setTried(true);
    setError(null);
    if (errorCount) {
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[data-refer-patient] [aria-invalid="true"]')
          ?.scrollIntoView({ block: "center", behavior: "smooth" }),
      );
      return;
    }
    setBusy(true);
    try {
      const r = asked
        ? await api<Sent>("/api/me/care-requests", { body: asked })
        : await api<Sent>("/api/referrals/patient", { body: request });
      setSent(r);
      if (embedded) {
        window.parent.postMessage(
          {
            type: "medisense-referral",
            reference: r.reference,
            appCode: r.appCode,
            appEmail: r.appEmail,
          },
          window.location.origin,
        );
      }
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The referral couldn't be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-healthy-bg text-healthy">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <p className="text-section font-semibold text-ink-900">
          {start ? "Request sent" : "Referral sent"}
        </p>
        <p className="text-small text-ink-700">
          {self ? "Your request" : `${f.firstName}'s ${start ? "request" : "referral"}`} is with our
          admin team for review. Reference <span className="font-mono">{sent.reference}</span>.{" "}
          {start
            ? "You can follow it in My requests."
            : "It is linked to you, and you can follow it from your app."}
        </p>
        {embedded && (
          <Button
            variant="primary"
            onClick={() =>
              window.parent.postMessage(
                { type: "medisense-referral-close" },
                window.location.origin,
              )
            }
          >
            {start ? "Done" : "Back to the app"}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="@container flex flex-col gap-4 px-5 py-6" data-refer-patient>
      {family && (
        <Group
          title="You and them"
          description="You'll manage their visits, documents and payments from your account."
        >
          <PillGroup
            label="You are their"
            options={familyRelationships.map((r) => [r, r] as const)}
            value={relationship}
            onChange={setRelationship}
          />
        </Group>
      )}
      {!start && (
        <Group
          title="Referred by"
          description="You, the person making this referral. It stays linked to you so you can follow it."
        >
          <PillGroup
            label="Your relationship to the patient"
            options={relationships.map((r) => [r, r] as const)}
            value={referrer.role}
            onChange={(role) => setReferrer({ ...referrer, role })}
          />
          <div className="grid gap-4 @lg:grid-cols-2">
            <TextField
              label="Your name"
              required
              value={referrer.name}
              onChange={(name) => setReferrer({ ...referrer, name })}
              error={err("referrerName")}
            />
            <TextField
              label="Your mobile"
              type="tel"
              value={referrer.phone}
              onChange={(phone) => setReferrer({ ...referrer, phone })}
              error={err("referrerPhone")}
              placeholder="04xx xxx xxx"
            />
            <TextField
              label="Your email"
              type="email"
              value={referrer.email}
              onChange={(email) => setReferrer({ ...referrer, email })}
              error={err("referrerEmail")}
            />
            <TextField
              label="Practice or organisation"
              value={referrer.organisation}
              onChange={(organisation) => setReferrer({ ...referrer, organisation })}
            />
          </div>
        </Group>
      )}

      <Group title={self ? "About you" : family ? "Your family member" : "Patient"}>
        {start?.fixed && (
          <p className="text-small text-ink-700">
            For <span className="font-semibold text-ink-900">{`${f.firstName} ${f.lastName}`}</span>
            , born {birthDate(f.dateOfBirth)}. These come from your record.
          </p>
        )}
        <div className="grid gap-4 @lg:grid-cols-2">
          {!start?.fixed && (
            <>
              <TextField
                label="First name"
                required
                value={f.firstName}
                onChange={(v) => up({ firstName: v })}
                error={err("firstName")}
              />
              <TextField
                label="Last name"
                required
                value={f.lastName}
                onChange={(v) => up({ lastName: v })}
                error={err("lastName")}
              />
              <DateField
                label="Date of birth"
                required
                value={f.dateOfBirth}
                onChange={(v) => up({ dateOfBirth: v })}
                error={err("dateOfBirth")}
              />
            </>
          )}
          <TextField
            label={family ? "Mobile we should call" : "Mobile"}
            type="tel"
            required
            value={f.mobile}
            onChange={(v) => up({ mobile: v })}
            error={err("mobile")}
            placeholder="04xx xxx xxx"
          />
          {!self && (
            <div className="@lg:col-span-2">
              <TextField
                label={family ? "Their email" : "Email"}
                type="email"
                value={f.email}
                onChange={(v) => up({ email: v })}
                error={err("email")}
                hint={
                  family
                    ? "With their own email they can sign in too. Without one, you manage everything."
                    : undefined
                }
              />
            </div>
          )}
        </div>
      </Group>

      <Group title="Funding and contact">
        <PillGroup
          label="Funding"
          options={formFunding.map((x) => [x, formFundingLabel[x]] as const)}
          value={f.funding}
          onChange={(funding) => up({ funding })}
          error={err("funding")}
        />
        {f.funding === "NDIS" && (
          <div className="grid gap-4 @lg:grid-cols-2">
            <TextField
              label="NDIS number"
              required
              value={ndis.number}
              onChange={(number) => setNdis({ ...ndis, number })}
              error={err("ndisNumber")}
            />
            <DateField
              label="Plan end date"
              required
              value={ndis.planEndDate}
              onChange={(planEndDate) => setNdis({ ...ndis, planEndDate })}
              error={err("planEndDate")}
            />
            <div className="@lg:col-span-2">
              <PillGroup
                label="Plan type"
                options={planTypes.map((p) => [p, p] as const)}
                value={ndis.planType}
                onChange={(planType) => setNdis({ ...ndis, planType })}
                error={err("planType")}
              />
            </div>
          </div>
        )}
        <fieldset className="grid gap-4 @lg:grid-cols-2">
          <legend className="mb-1.5 text-caption font-semibold text-ink-700">
            Emergency contact
          </legend>
          <TextField
            label="Name"
            value={f.emergencyName}
            onChange={(v) => up({ emergencyName: v })}
            error={err("emergencyName")}
          />
          <TextField
            label="Mobile"
            type="tel"
            value={f.emergencyMobile}
            onChange={(v) => up({ emergencyMobile: v })}
            error={err("emergencyMobile")}
            placeholder="04xx xxx xxx"
          />
        </fieldset>
      </Group>

      <Group title={self ? "What you need" : "What they need"}>
        <PillGroup
          label="Therapy"
          options={intakeTherapies.map((d) => [d, therapyLabel(d)] as const)}
          value={f.discipline}
          onChange={(discipline) => up({ discipline })}
          error={err("discipline")}
        />
        <PillGroup
          label="Where"
          options={settings.map((s) => [s, formSettingLabel[s]] as const)}
          value={f.setting === "clinic" ? "" : f.setting}
          onChange={(setting) => up({ setting })}
          error={err("setting")}
        />
        <PillGroup
          label="How soon"
          options={urgencies.map((u) => [u, urgencyLabel[u]] as const)}
          value={f.urgency}
          onChange={(urgency) => up({ urgency })}
          error={err("urgency")}
        />
        <PillGroup
          label="Reason"
          options={reasonCodes.map((r) => [r, reasonLabel[r]] as const)}
          value={f.reasonCode}
          onChange={(reasonCode) => up({ reasonCode })}
          error={err("reasonCode")}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-caption font-semibold text-ink-700">Safety alerts (optional)</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Safety alerts">
            {safetyAlerts.map((a) => {
              const on = f.alerts.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    up({ alerts: on ? f.alerts.filter((x) => x !== a) : [...f.alerts, a] })
                  }
                  className={cn(
                    "flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small transition-colors duration-140 active:scale-[0.98]",
                    on
                      ? "border-over bg-over-bg font-semibold text-over"
                      : "border-border-strong bg-surface text-ink-900 hover:border-over",
                  )}
                >
                  {on && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                  {safetyAlertLabel[a]}
                </button>
              );
            })}
          </div>
          {f.alerts.includes("allergies") && (
            <TextField
              label={self ? "What you're allergic to" : "What they're allergic to"}
              required
              value={f.allergyNote}
              onChange={(v) => up({ allergyNote: v })}
              error={err("allergyNote")}
            />
          )}
        </div>
        {start && (
          <TextArea
            label="Anything that could be unsafe at a visit"
            hint="Behaviours of concern, a pet, someone at the address. Our clinical lead reads this first."
            rows={3}
            assist={false}
            value={risk}
            onChange={setRisk}
          />
        )}
      </Group>

      <Group title="Address">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common suburbs">
          {quickSuburbs.map(([suburb, postcode]) => (
            <button
              key={suburb}
              type="button"
              onClick={() => up({ suburb, postcode })}
              className="h-8 cursor-pointer rounded-full border border-border-strong bg-surface px-3 text-caption text-ink-900 hover:border-accent hover:bg-accent-tint"
            >
              {suburb}
            </button>
          ))}
        </div>
        <div className="grid gap-4 @lg:grid-cols-2">
          <div className="@lg:col-span-2">
            <TextField
              label="Street address"
              required
              value={f.street}
              onChange={(v) => up({ street: v })}
              error={err("street")}
            />
          </div>
          <TextField
            label="Suburb"
            required
            value={f.suburb}
            onChange={(v) => up({ suburb: v })}
            error={err("suburb")}
          />
          <TextField
            label="Postcode"
            required
            value={f.postcode}
            onChange={(v) => up({ postcode: v })}
            error={err("postcode")}
          />
        </div>
      </Group>

      <Group title="Consent">
        <Tick
          checked={f.consentCare}
          onChange={(v) => up({ consentCare: v })}
          error={err("consentCare")}
        >
          {self
            ? "I agree to care and to Medisense keeping a clinical record about me."
            : family
              ? "They agree to care and a clinical record, or I'm their guardian and agree for them."
              : "The patient (or their guardian) agrees to care and a clinical record, and I'm allowed to make this referral."}
        </Tick>
        <Tick
          checked={f.consentShare}
          onChange={(v) => up({ consentShare: v })}
          error={err("consentShare")}
        >
          {self
            ? "I agree that my details can be shared with the clinicians involved."
            : "The patient (or their guardian) agrees we can share their details with the clinicians involved."}
        </Tick>
      </Group>

      <div className="sticky bottom-0 -mx-1 flex flex-col gap-2 border-t border-border bg-surface px-1 pt-4 pb-1">
        {tried && errorCount > 0 && (
          <p role="alert" className="text-small font-medium text-over">
            {errorCount === 1 ? "One answer needs" : `${errorCount} answers need`} attention before
            sending.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
            {error}
          </p>
        )}
        <Button variant="primary" className="w-full" disabled={busy} onClick={() => void send()}>
          <Send className="size-4" aria-hidden="true" />
          {busy ? "Sending…" : start ? "Send request" : "Send referral"}
        </Button>
        <p className="text-caption text-ink-500">
          Our admin team reviews every {start ? "request" : "referral"} first. Nothing is booked
          yet.
        </p>
      </div>
    </div>
  );
}

/** One answer from a short list, as pills, with its error under it. */
function PillGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | "";
  onChange: (value: T) => void;
  error?: string | undefined;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-caption font-semibold text-ink-700">{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        aria-invalid={Boolean(error)}
        className="flex flex-wrap gap-1.5"
      >
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={cn(
              "flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-small transition-colors duration-140 active:scale-[0.98]",
              value === id
                ? "border-accent-fill bg-accent-fill font-semibold text-on-accent"
                : error
                  ? "border-over bg-surface text-ink-900 hover:bg-accent-tint"
                  : "border-border-strong bg-surface text-ink-900 hover:border-accent hover:bg-accent-tint",
            )}
          >
            {value === id && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
            {text}
          </button>
        ))}
      </div>
      {error && <span className="text-caption font-medium text-over">{error}</span>}
    </div>
  );
}
