"use client";

import { CheckCircle2, Send } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/sheet";
import { disciplines, contactMethods, type Discipline } from "@/lib/live/catalogue";
import { api, useSession, useToday } from "@/lib/live/client";
import {
  emptySection,
  intakeSectionInfo,
  patientReferralRules,
  patientReferralSchema,
  referralSections,
  type ReferralSection,
  type SectionValues,
} from "@/lib/live/intake";
import { Tick, TextField, DateField } from "../form-bits";
import { Group, Pills, setPath } from "./add-patient-form";
import { IntakeToggle, SectionBody, type AllSectionValues } from "./intake-sections";

type Sent = {
  id: string;
  reference: string;
  trackingToken: string;
  appCode: string;
  appEmail: string;
};

type Sections = { [K in ReferralSection]: { on: boolean; values: SectionValues[K] } };

const blankSections = (): Sections =>
  Object.fromEntries(
    referralSections.map((s) => [s, { on: s === "address", values: emptySection(s) }]),
  ) as Sections;

/**
 * Refer a new patient. The questions are the ones add-patient asks, minus the visit: the
 * referrer's details are what link the referral to them, and admin review accepts it.
 */
export function ReferPatientForm({ embedded = false }: { embedded?: boolean }) {
  const today = useToday() ?? "";
  const { user } = useSession();
  const [referrer, setReferrer] = useState<
    Omit<ReturnType<typeof emptySection<"referral">>, "name" | "email"> & {
      name?: string;
      email?: string;
    }
  >(emptySection("referral"));
  const [core, setCore] = useState({
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    phone: "",
    email: "",
    contactMethod: "Phone" as (typeof contactMethods)[number],
    caller: "someone-else" as "patient" | "someone-else",
    discipline: "" as Discipline | "",
    reason: "",
  });
  const [sections, setSections] = useState<Sections>(blankSections);
  const [declaration, setDeclaration] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);

  // A signed-in patient is the referrer: their details are the starting point, kept as the link.
  const who = {
    ...referrer,
    name: referrer.name ?? user?.name ?? "",
    email: referrer.email ?? user?.email ?? "",
  };

  const up = (patch: Partial<typeof core>) => setCore((c) => ({ ...c, ...patch }));

  const payload = {
    referrer: who,
    core: { ...core, discipline: core.discipline },
    sections: Object.fromEntries(
      referralSections.filter((s) => sections[s].on).map((s) => [s, sections[s].values]),
    ),
    declaration,
  };

  const errors = ((): Record<string, string> => {
    const found: Record<string, string> = {};
    const parsed = patientReferralSchema.safeParse(payload);
    const rules = patientReferralRules(payload as never, today);
    for (const issue of [...(parsed.success ? [] : parsed.error.issues), ...rules]) {
      const path = issue.path.map(String).join(".");
      found[path] ??= path === "core.discipline" ? "Choose the kind of help needed" : issue.message;
    }
    return found;
  })();
  const err = (path: string) => (tried ? errors[path] : undefined);
  const problemsIn = (s: ReferralSection) =>
    tried ? Object.keys(errors).filter((k) => k.startsWith(`sections.${s}`)).length : 0;

  async function send() {
    setTried(true);
    setError(null);
    if (Object.keys(errors).length) {
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[data-refer-patient] [aria-invalid="true"], [data-problem]')
          ?.scrollIntoView({ block: "center", behavior: "smooth" }),
      );
      return;
    }
    setBusy(true);
    try {
      const r = await api<Sent>("/api/referrals/patient", { body: payload });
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
        <p className="text-section font-semibold text-ink-900">Referral sent</p>
        <p className="text-small text-ink-700">
          {core.firstName}&apos;s referral is with our admin team for review. Reference{" "}
          <span className="font-mono">{sent.reference}</span>. It is linked to you, and you can
          follow it from your app.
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
            Back to the app
          </Button>
        )}
      </div>
    );
  }

  const values = Object.fromEntries(
    referralSections.map((s) => [s, sections[s].values]),
  ) as unknown as AllSectionValues;
  const errorCount = Object.keys(errors).length;

  return (
    <div className="flex flex-col gap-6 px-5 py-6" data-refer-patient>
      <Group
        title="Referred by"
        description="You, the person making this referral. It stays linked to you so you can follow it."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Pills
              label="Your relationship to the patient"
              options={[
                ["Parent or guardian", "Parent or guardian"],
                ["Authorised representative", "Representative"],
                ["Support coordinator", "Support coordinator"],
                ["Other referrer", "Other"],
              ]}
              value={referrer.role === "Participant" ? "Other referrer" : referrer.role}
              onChange={(v) => setReferrer({ ...who, role: v })}
            />
          </div>
          <TextField
            label="Your name"
            required
            value={who.name}
            onChange={(v) => setReferrer({ ...who, name: v })}
            error={err("referrer.name")}
          />
          <TextField
            label="Your phone"
            type="tel"
            value={referrer.phone}
            onChange={(v) => setReferrer({ ...who, phone: v })}
            error={err("referrer.phone")}
          />
          <TextField
            label="Your email"
            type="email"
            value={who.email}
            onChange={(v) => setReferrer({ ...who, email: v })}
            error={err("referrer.email")}
          />
          <TextField
            label="Organisation"
            value={referrer.organisation}
            onChange={(v) => setReferrer({ ...who, organisation: v })}
          />
        </div>
      </Group>

      <Group title="Patient">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label="First name"
            required
            value={core.firstName}
            onChange={(v) => up({ firstName: v })}
            error={err("core.firstName")}
          />
          <TextField
            label="Last name"
            required
            value={core.lastName}
            onChange={(v) => up({ lastName: v })}
            error={err("core.lastName")}
          />
          <DateField
            label="Date of birth"
            required
            value={core.dateOfBirth}
            onChange={(v) => up({ dateOfBirth: v })}
            error={err("core.dateOfBirth")}
          />
          <div />
          <TextField
            label="Phone"
            type="tel"
            value={core.phone}
            onChange={(v) => up({ phone: v })}
            error={err("core.phone")}
            hint="A phone or an email is needed"
          />
          <TextField
            label="Email"
            type="email"
            value={core.email}
            onChange={(v) => up({ email: v })}
            error={err("core.email")}
          />
          <Pills
            label="Best way to reach them"
            options={contactMethods.map((m) => [m, m] as const)}
            value={core.contactMethod}
            onChange={(v) => up({ contactMethod: v })}
          />
          <Pills
            label="Who's calling"
            options={[
              ["patient", "The patient"],
              ["someone-else", "Someone for them"],
            ]}
            value={core.caller}
            onChange={(v) => up({ caller: v })}
          />
          <Field label="Kind of help needed" error={err("core.discipline")}>
            <Select
              aria-label="Kind of help needed"
              value={core.discipline}
              onChange={(e) => up({ discipline: e.target.value as Discipline | "" })}
            >
              <option value="">Choose a discipline</option>
              {disciplines.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </Select>
          </Field>
          <div className="md:col-span-2">
            <TextField
              label="Reason, in the patient's words"
              required
              value={core.reason}
              onChange={(v) => up({ reason: v })}
              error={err("core.reason")}
              placeholder="Getting dressed has become hard since the fall"
            />
          </div>
        </div>
      </Group>

      <Group
        title="More details"
        description="Switch on what you have now. Anything left off, intake completes with the family later."
      >
        <div className="flex flex-col gap-3">
          {referralSections.map((s) => {
            const locked = s === "address" ? "A referral needs the patient's address" : undefined;
            const on = sections[s].on || Boolean(locked);
            return (
              <div key={s} data-problem={problemsIn(s) ? "" : undefined} tabIndex={-1}>
                <IntakeToggle
                  title={intakeSectionInfo[s].title}
                  on={on}
                  onToggle={() =>
                    setSections((all) => ({ ...all, [s]: { ...all[s], on: !all[s].on } }))
                  }
                  summary={on ? "Sent with the referral" : "Left off: intake completes it later"}
                  problems={problemsIn(s)}
                  {...(locked ? { locked } : {})}
                >
                  <SectionBody
                    section={s}
                    values={values}
                    set={(path, value) =>
                      setSections((all) => ({
                        ...all,
                        [s]: { ...all[s], values: setPath(all[s].values, path, value) },
                      }))
                    }
                    err={(path) => err(`sections.${s}.${path}`)}
                    today={today}
                  />
                </IntakeToggle>
                {tried && errors[`sections.${s}`] && (
                  <p className="mt-1 text-caption font-medium text-over">
                    {errors[`sections.${s}`]}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </Group>

      <Tick checked={declaration} onChange={setDeclaration} error={err("declaration")}>
        I&apos;m allowed to make this referral, and the patient (or their guardian) agrees we can
        share it with the clinicians involved.
      </Tick>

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
          {busy ? "Sending…" : "Send referral"}
        </Button>
        <p className="text-caption text-ink-500">
          Our admin team reviews every referral before the patient is added. Nothing is booked yet.
        </p>
      </div>
    </div>
  );
}
