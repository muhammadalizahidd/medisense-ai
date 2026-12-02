"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileUp,
  Lock,
  Paperclip,
  Trash2,
  FlaskConical,
  FileSignature,
  MapPin,
  Pencil,
  Phone,
  Users,
  ChevronDown,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { PhotoPicker } from "@/components/ui/photo-picker";
import { Field } from "@/components/ui/sheet";
import { Select } from "@/components/ui/select";
import { useNow, useToday } from "@/lib/live/client";
import {
  australianStates,
  contactMethods,
  contactRoles,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPES,
  documentKinds,
  fundingStreams,
  isInPerson,
  planTypes,
  serviceLocations,
  submitterRoles,
  yesNoUnknown,
  yesNoUnsure,
  type DocumentKind,
  type YesNoUnsure,
} from "@/lib/live/catalogue";
import {
  emptyReferral,
  sampleReferral,
  linkedContact,
  referralRules,
  referralSchema,
  resolveContacts,
  sameContact,
  supportLine,
  type ReferralInput,
} from "@/lib/live/referral";
import { cn } from "@/lib/cn";
import { Skeleton } from "./bits";
import { Choice, DateField, FormGroup, TextArea, TextField, Tick } from "./form-bits";
import { SupportPicker } from "./support-picker";
import {
  markPresetUsed,
  presetReferral,
  referralPresets,
  resetPresets,
  usedPresets,
  type ReferralPreset,
} from "@/lib/live/referral-presets";
import type { KnownPatient } from "@/lib/live/referral";

/** A step holds one or more sections of the form; each section owns part of the referral. */
type Step = { id: string; title: string; caption: string; sections: string[]; paths: string[] };

const steps: Step[] = [
  {
    id: "who",
    title: "Who is this for",
    caption: "You and the participant",
    sections: ["you", "participant"],
    paths: ["submitter", "participant"],
  },
  {
    id: "funding",
    title: "Funding",
    caption: "NDIS plan or other payer",
    sections: ["funding"],
    paths: ["funding"],
  },
  {
    id: "contacts",
    title: "Contacts and visits",
    caption: "Who signs, who to call, where",
    sections: ["contacts", "location"],
    paths: ["supportCoordinator", "signatory", "booking", "location"],
  },
  {
    id: "needs",
    title: "What's needed",
    caption: "Supports, health and safety",
    sections: ["supports", "clinical"],
    paths: ["supports", "clinical"],
  },
  {
    id: "send",
    title: "Goals and send",
    caption: "Goals, files, check and consent",
    sections: ["goals", "review"],
    paths: ["goals", "comments", "consent"],
  },
];

/** Where each step of the earlier nine-step form now lives, so an old draft reopens in place. */
const stepFromNineStepForm = [0, 0, 1, 2, 2, 3, 3, 4, 4];

/** "Tue, 10 Nov 2026": the year matters, because a lapsed plan may be years old. */
const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

type Attached = { id: string; file: File; kind: DocumentKind };
type Sent = {
  id: string;
  reference: string;
  trackingToken: string;
  appCode: string;
  appEmail: string;
};

type Props = {
  mode: "public" | "staff";
  staffName?: string;
  /** Inside the patient app: tells the app when it's sent, and offers a way back. */
  embedded?: boolean;
  /** A signed-in patient: their verified details start the form, and stay editable. */
  known?: KnownPatient | null;
};

/** Sets a value deep inside the form by its dotted path, without mutating the original. */
function setIn<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  const source = obj as Record<string, unknown>;
  return {
    ...source,
    [head!]: rest.length ? setIn(source[head!], rest.join("."), value) : value,
  } as T;
}

/**
 * The participant referral (requirements phases 1–2). Works without an account; staff use the same
 * form to enter a referral they received by phone or email. A draft stays on this device.
 */
export function ReferralForm(props: Props) {
  // The draft lives in this browser, so the form is drawn once the page is running there.
  if (useNow() === null) return <Skeleton className="h-150" />;
  return <ReferralFormBody {...props} />;
}

type Draft = { form: ReferralInput; step: number; v?: number };

function readDraft(key: string): Draft | null {
  try {
    const saved = window.localStorage.getItem(key);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as Draft;
    const blank = emptyReferral();
    // Drafts from before a field existed get its blank value.
    const funding = { ...blank.funding, ...parsed.form.funding };
    if (funding.fundingPeriods === ("Unknown" as string)) funding.fundingPeriods = "Unsure";
    return {
      form: { ...blank, ...parsed.form, funding },
      step: Math.min(
        parsed.v === 2 ? (parsed.step ?? 0) : (stepFromNineStepForm[parsed.step ?? 0] ?? 0),
        steps.length - 1,
      ),
    };
  } catch {
    // A damaged draft is ignored; the form starts fresh.
    return null;
  }
}

function ReferralFormBody({ mode, staffName, embedded = false, known = null }: Props) {
  const draftKey = `medisense-referral-draft-${known ? `app-${known.mrn}` : embedded ? "app" : mode}`;
  const [draft] = useState(() => readDraft(draftKey));
  const [form, setForm] = useState<ReferralInput>(() => {
    if (draft) return draft.form;
    const blank = emptyReferral();
    if (known) {
      const name = `${known.firstName} ${known.lastName}`.trim();
      blank.submitter = {
        ...blank.submitter,
        role: "Participant",
        name,
        email: known.email,
        phone: known.phone,
      };
      blank.participant = {
        ...blank.participant,
        firstName: known.firstName,
        lastName: known.lastName,
        dateOfBirth: known.dateOfBirth,
        email: known.email,
        phone: known.phone,
        address: known.address,
      };
      blank.funding = {
        ...blank.funding,
        source: known.funding,
        ndisNumber: known.ndisNumber,
        planEndDate: known.planEndDate,
        planType: known.planType,
      };
    }
    if (mode === "staff") {
      blank.submitter = {
        ...blank.submitter,
        role: "Other referrer",
        name: staffName ?? "",
        organisation: "Medisense intake",
        authorityConfirmed: true,
      };
    }
    return blank;
  });
  const restored = draft !== null;
  const [step, setStep] = useState(draft?.step ?? 0);
  /** The furthest step reached, so the rail can jump forward again after going back. */
  const [reached, setReached] = useState(draft?.step ?? 0);
  /** Set by Edit on the review, so Continue goes straight back to it. */
  const [reviewing, setReviewing] = useState(false);
  const [editSubmitter, setEditSubmitter] = useState(false);
  const [hasCoordinator, setHasCoordinator] = useState<YesNoUnsure | "">(() => {
    const c = form.supportCoordinator;
    return c.name || c.email || c.phone ? "Yes" : "";
  });
  const [bookingSame, setBookingSame] = useState(() => sameContact(form.signatory, form.booking));
  /** What's checked and sent: linked contacts filled from the person they point to. */
  const resolved = useMemo(() => resolveContacts(form, bookingSame), [form, bookingSame]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Attached[]>([]);
  /** Staff only: the participant's photo, moved to their record when the referral is accepted. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const today = useToday() ?? "";
  // A lapsed plan is often mid-renewal, so it's allowed once the referrer says so, not refused.
  const planEnded =
    form.funding.source === "NDIS" &&
    Boolean(today) &&
    Boolean(form.funding.planEndDate) &&
    form.funding.planEndDate < today;

  // The draft (lifecycle status: Draft) is kept on this device until the referral is sent.
  useEffect(() => {
    if (sent) return;
    const t = setTimeout(
      () => window.localStorage.setItem(draftKey, JSON.stringify({ form, step, v: 2 })),
      400,
    );
    return () => clearTimeout(t);
  }, [form, step, draftKey, sent]);

  const clearError = (path: string) =>
    setErrors((e) => {
      if (!e[path]) return e;
      const next = { ...e };
      delete next[path];
      return next;
    });
  const set = (path: string, value: unknown) => {
    setForm((f) => setIn(f, path, value));
    clearError(path);
    // Any email given can satisfy "an email for the participant or the booking contact".
    if (path.endsWith("email")) clearError("booking.email");
  };
  const goTo = (target: number) => {
    setStep(target);
    setReached((r) => Math.max(r, target));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const err = (path: string) => errors[path];

  function issuesFor(only?: string[]) {
    const result = referralSchema.safeParse(resolved);
    const found: Record<string, string> = {};
    const issues = [...(result.success ? [] : result.error.issues), ...referralRules(resolved)];
    for (const issue of issues) {
      const key = issue.path.join(".");
      if (only && !only.includes(String(issue.path[0]))) continue;
      found[key] ??= issue.message;
    }
    if ((!only || only.includes("participant")) && form.participant.dateOfBirth > today && today) {
      found["participant.dateOfBirth"] = "The date of birth can't be in the future";
    }
    if ((!only || only.includes("funding")) && planEnded && !form.funding.planRenewing) {
      found["funding.planEndDate"] ??=
        `This plan ended on ${longDate(form.funding.planEndDate)}. Enter the current plan's end date, or tick that it's being renewed.`;
    }
    return found;
  }

  /** Takes the person to the first answer that needs attention, once the errors are drawn. */
  function focusFirstProblem() {
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>(
        '[data-referral-step] [aria-invalid="true"]',
      );
      if (!first) return;
      const target =
        first.getAttribute("role") === "radiogroup"
          ? (first.querySelector<HTMLElement>('[role="radio"]') ?? first)
          : first;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function next() {
    const found = issuesFor(steps[step]!.paths);
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstProblem();
      return;
    }
    if (reviewing) {
      setReviewing(false);
      goTo(steps.length - 1);
      return;
    }
    goTo(Math.min(step + 1, steps.length - 1));
  }

  function addFiles(list: FileList | null) {
    setFileError(null);
    if (!list) return;
    const incoming = [...list];
    const bad = incoming.find(
      (f) => !(DOCUMENT_TYPES as readonly string[]).includes(f.type) || f.size > DOCUMENT_MAX_BYTES,
    );
    if (bad) {
      setFileError(`${bad.name}: use a PDF, JPG, PNG or Word file up to 5 MB.`);
      return;
    }
    if (files.length + incoming.length > 6) {
      setFileError("Attach up to 6 files.");
      return;
    }
    setFiles((f) => [
      ...f,
      ...incoming.map((file) => ({
        id: crypto.randomUUID(),
        file,
        kind: (/plan/i.test(file.name) ? "NDIS plan" : "Other") as DocumentKind,
      })),
    ]);
  }

  const [presetId, setPresetId] = useState<string | null>(null);

  async function submit() {
    const found = issuesFor();
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      const at = steps.findIndex((s) => s.paths.includes(first.split(".")[0]!));
      if (at >= 0) setStep(at);
      setReviewing(at >= 0 && at !== steps.length - 1);
      focusFirstProblem();
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      const body = new FormData();
      body.set("referral", JSON.stringify(resolved));
      if (mode === "staff" && photo) body.set("photo", photo);
      for (const f of files) {
        body.append("files", f.file);
        body.append("kinds", f.kind);
      }
      const response = await fetch(mode === "staff" ? "/api/care/referrals" : "/api/referrals", {
        method: "POST",
        body,
      });
      const json = (await response.json()) as Sent & { error?: string };
      if (!response.ok) throw new Error(json.error ?? "The referral couldn't be sent.");
      window.localStorage.removeItem(draftKey);
      if (presetId) markPresetUsed(presetId);
      setSent(json);
      if (embedded) {
        window.parent.postMessage(
          {
            type: "medisense-referral",
            reference: json.reference,
            appCode: json.appCode,
            appEmail: json.appEmail,
          },
          window.location.origin,
        );
      }
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "The referral couldn't be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const stepsWithErrors = useMemo(
    () =>
      new Set(
        Object.keys(errors).map((k) => steps.findIndex((s) => s.paths.includes(k.split(".")[0]!))),
      ),
    [errors],
  );

  if (sent) {
    return (
      <ReferralSent sent={sent} mode={mode} embedded={embedded} name={form.participant.firstName} />
    );
  }

  const current = steps[step]!;
  const shows = (section: string) => current.sections.includes(section);
  /** Staff are known, so "About you" is one line unless it needs changing. */
  const submitterOpen =
    mode !== "staff" ||
    editSubmitter ||
    Object.keys(errors).some((k) => k.startsWith("submitter."));
  const contactProps = { form, set, err, onEditParticipant: () => goTo(0) };
  /** Edit on the review: open that step, and come back to the review on Continue. */
  const editStep = (target: number) => {
    setReviewing(true);
    goTo(target);
  };
  const ndis = form.funding.source === "NDIS";
  const inPerson = isInPerson(form.location.type);

  const restoredNote = restored && step === 0 && (
    <p className="mt-3 flex flex-wrap items-center gap-2 rounded-control bg-accent-tint px-3 py-2 text-small">
      We brought back the draft you started on this device.
      <button
        type="button"
        className="cursor-pointer font-semibold text-accent underline"
        onClick={() => {
          window.localStorage.removeItem(draftKey);
          window.location.reload();
        }}
      >
        Start again
      </button>
    </p>
  );
  const body = (
    <div className="flex flex-col gap-6">
      {known && shows("participant") && (
        <p className="rounded-control border border-accent/30 bg-accent-tint px-3 py-2.5 text-small text-ink-900">
          {form.submitter.role === "Participant" ? (
            <>
              Filled in from your Medisense record (<span className="font-mono">{known.mrn}</span>).
              Check it and change anything that&apos;s out of date. This referral joins your record;
              it doesn&apos;t create a new one.
            </>
          ) : (
            <>
              You&apos;re referring someone else. Enter their details as the participant: the
              referral starts their own record, not yours.
            </>
          )}
        </p>
      )}
      {shows("you") && !submitterOpen && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-control bg-sunken px-3 py-2.5 text-small text-ink-700">
          <span>
            Entered by <span className="font-semibold text-ink-900">{form.submitter.name}</span>
            {form.submitter.organisation && ` · ${form.submitter.organisation}`}
          </span>
          <button
            type="button"
            onClick={() => setEditSubmitter(true)}
            className="cursor-pointer font-semibold text-accent underline-offset-2 hover:underline"
          >
            Change
          </button>
        </p>
      )}
      {shows("you") && submitterOpen && (
        <FormGroup
          title="Who is making this referral?"
          description="You don't need an account. We'll give you a private link to follow the referral."
        >
          <div className="md:col-span-2">
            <Choice
              label="I am the"
              options={submitterRoles}
              value={form.submitter.role}
              onChange={(v) => {
                // Referring someone else from a signed-in account: the participant isn't you, so
                // the details filled in from your record are cleared for theirs.
                if (
                  known &&
                  v !== "Participant" &&
                  form.participant.firstName === known.firstName &&
                  form.participant.lastName === known.lastName
                ) {
                  setForm((f) => ({
                    ...f,
                    participant: {
                      ...f.participant,
                      firstName: "",
                      lastName: "",
                      dateOfBirth: "",
                      email: "",
                      phone: "",
                    },
                  }));
                }
                set("submitter.role", v);
              }}
            />
          </div>
          <TextField
            label="Your name"
            required
            value={form.submitter.name}
            onChange={(v) => set("submitter.name", v)}
            error={err("submitter.name")}
            autoComplete="name"
          />
          <TextField
            label="Organisation"
            value={form.submitter.organisation}
            onChange={(v) => set("submitter.organisation", v)}
            hint="If you're referring on behalf of an organisation"
          />
          <TextField
            label="Your email"
            type="email"
            value={form.submitter.email}
            onChange={(v) => set("submitter.email", v)}
            error={err("submitter.email")}
            autoComplete="email"
          />
          <TextField
            label="Your phone"
            type="tel"
            value={form.submitter.phone}
            onChange={(v) => set("submitter.phone", v)}
            error={err("submitter.phone")}
            autoComplete="tel"
          />
          <div className="md:col-span-2">
            <Tick
              checked={form.submitter.authorityConfirmed}
              onChange={(v) => set("submitter.authorityConfirmed", v)}
              error={err("submitter.authorityConfirmed")}
            >
              I confirm I am the participant, or I have their consent or the legal authority to
              refer them. Medisense may ask for evidence of that authority.
            </Tick>
          </div>
        </FormGroup>
      )}

      {shows("participant") && (
        <>
          <FormGroup title="Participant">
            {mode === "staff" && (
              <div className="md:col-span-2">
                <PhotoPicker
                  name={`${form.participant.firstName} ${form.participant.lastName}`.trim()}
                  value={photo}
                  onChange={setPhoto}
                  kind="patient"
                  label="Participant photo"
                />
              </div>
            )}
            <TextField
              label="First name"
              required
              value={form.participant.firstName}
              onChange={(v) => set("participant.firstName", v)}
              error={err("participant.firstName")}
            />
            <TextField
              label="Last name"
              required
              value={form.participant.lastName}
              onChange={(v) => set("participant.lastName", v)}
              error={err("participant.lastName")}
            />
            <DateField
              label="Date of birth"
              required
              value={form.participant.dateOfBirth}
              onChange={(v) => set("participant.dateOfBirth", v)}
              error={err("participant.dateOfBirth")}
            />
            <span className="hidden md:block" />
            <TextField
              label="Participant email"
              type="email"
              value={form.participant.email}
              onChange={(v) => set("participant.email", v)}
              error={err("participant.email")}
              hint="Used for the patient app, if they'd like it"
            />
            <TextField
              label="Participant phone"
              type="tel"
              value={form.participant.phone}
              onChange={(v) => set("participant.phone", v)}
              error={err("participant.phone")}
            />
          </FormGroup>
          <FormGroup title="Current address">
            <div className="md:col-span-2">
              <TextField
                label="Street address"
                required
                value={form.participant.address.street}
                onChange={(v) => set("participant.address.street", v)}
                error={err("participant.address.street")}
                autoComplete="street-address"
              />
            </div>
            <TextField
              label="Suburb"
              required
              value={form.participant.address.suburb}
              onChange={(v) => set("participant.address.suburb", v)}
              error={err("participant.address.suburb")}
            />
            <div className="grid grid-cols-2 gap-4">
              <Field label="State">
                <Select
                  value={form.participant.address.state}
                  onChange={(e) => set("participant.address.state", e.target.value)}
                >
                  {australianStates.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </Field>
              <TextField
                label="Postcode"
                required
                value={form.participant.address.postcode}
                onChange={(v) => set("participant.address.postcode", v)}
                error={err("participant.address.postcode")}
              />
            </div>
          </FormGroup>
        </>
      )}

      {shows("funding") && (
        <FormGroup title="How will services be funded?">
          <div className="md:col-span-2">
            <Choice
              label="Funding source"
              options={fundingStreams}
              value={form.funding.source}
              onChange={(v) => set("funding.source", v)}
            />
          </div>
          {ndis ? (
            <>
              <TextField
                label="NDIS number"
                required
                value={form.funding.ndisNumber}
                onChange={(v) => set("funding.ndisNumber", v)}
                error={err("funding.ndisNumber")}
              />
              <DateField
                label="Plan end date"
                required
                value={form.funding.planEndDate}
                onChange={(v) => {
                  set("funding.planEndDate", v);
                  if (form.funding.planRenewing) set("funding.planRenewing", false);
                }}
                error={err("funding.planEndDate")}
              />
              {planEnded && (
                <div className="flex flex-col gap-2 md:col-span-2">
                  <p className="flex items-start gap-2 rounded-control bg-watch-bg px-3 py-2 text-small text-watch">
                    <AlertTriangle className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                    This plan ended on {longDate(form.funding.planEndDate)}. Visits are booked
                    against a current plan.
                  </p>
                  <Tick
                    checked={form.funding.planRenewing ?? false}
                    onChange={(v) => {
                      set("funding.planRenewing", v);
                      if (v) clearError("funding.planEndDate");
                    }}
                  >
                    The plan is being renewed. Medisense will ask for the new plan before booking.
                  </Tick>
                </div>
              )}
              <div className="md:col-span-2">
                <Choice
                  label="Plan type"
                  options={planTypes}
                  value={form.funding.planType}
                  onChange={(v) => set("funding.planType", v)}
                  error={err("funding.planType")}
                />
              </div>
              <div className="md:col-span-2">
                <Choice
                  label="Does the plan have funding periods?"
                  options={yesNoUnsure}
                  value={form.funding.fundingPeriods}
                  onChange={(v) => {
                    set("funding.fundingPeriods", v);
                    if (v === "Yes" && !form.funding.periods.length) {
                      set("funding.periods", [{ start: "", end: "" }]);
                    }
                  }}
                />
              </div>
              {form.funding.fundingPeriods === "Yes" && (
                <div className="flex flex-col gap-3 md:col-span-2">
                  <p className="text-small font-semibold">
                    Funding periods{" "}
                    <span className="font-normal text-ink-500">(from the plan)</span>
                  </p>
                  {form.funding.periods.map((period, i) => (
                    <div
                      key={i}
                      className="grid items-end gap-3 rounded-control border border-border p-3 md:grid-cols-[1fr_1fr_auto]"
                    >
                      <DateField
                        label={`Period ${i + 1} starts`}
                        required
                        value={period.start}
                        onChange={(v) =>
                          set(
                            "funding.periods",
                            form.funding.periods.map((x, j) => (j === i ? { ...x, start: v } : x)),
                          )
                        }
                        error={err(`funding.periods.${i}.start`)}
                      />
                      <DateField
                        label="Ends"
                        required
                        value={period.end}
                        onChange={(v) =>
                          set(
                            "funding.periods",
                            form.funding.periods.map((x, j) => (j === i ? { ...x, end: v } : x)),
                          )
                        }
                        error={err(`funding.periods.${i}.end`)}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={form.funding.periods.length === 1}
                        onClick={() =>
                          set(
                            "funding.periods",
                            form.funding.periods.filter((_, j) => j !== i),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                  {err("funding.periods") && (
                    <p role="alert" className="text-small text-over">
                      {err("funding.periods")}
                    </p>
                  )}
                  <div>
                    <Button
                      size="sm"
                      disabled={form.funding.periods.length >= 12}
                      onClick={() =>
                        set("funding.periods", [...form.funding.periods, { start: "", end: "" }])
                      }
                    >
                      Add another period
                    </Button>
                  </div>
                </div>
              )}
              {form.funding.planType === "Plan Managed" && (
                <>
                  <TextField
                    label="Plan manager company"
                    value={form.funding.planManagerCompany}
                    onChange={(v) => set("funding.planManagerCompany", v)}
                  />
                  <TextField
                    label="Plan manager email"
                    type="email"
                    value={form.funding.planManagerEmail}
                    onChange={(v) => set("funding.planManagerEmail", v)}
                    error={err("funding.planManagerEmail")}
                    hint="Where invoices go"
                  />
                </>
              )}
            </>
          ) : (
            <div className="md:col-span-2">
              <TextArea
                label={`${form.funding.source} details`}
                value={form.funding.otherDetails}
                onChange={(v) => set("funding.otherDetails", v)}
                rows={3}
                placeholder={
                  form.funding.source === "Workers Compensation"
                    ? "Insurer, claim number and case manager"
                    : form.funding.source === "Aged Care"
                      ? "Home Care Package level and provider, or other program"
                      : "Who pays, and any reference number"
                }
              />
            </div>
          )}
        </FormGroup>
      )}

      {shows("contacts") && (
        <>
          <FormGroup
            icon={Users}
            title="Support coordinator"
            description="Someone funded through the NDIS to coordinate the participant's supports."
          >
            <div className="md:col-span-2">
              <Choice
                label="Does the participant have a support coordinator?"
                options={yesNoUnsure}
                value={hasCoordinator}
                onChange={(v) => {
                  setHasCoordinator(v);
                  if (v !== "Yes") set("supportCoordinator", { name: "", email: "", phone: "" });
                }}
              />
            </div>
            {hasCoordinator === "Yes" && (
              <>
                <TextField
                  label="Coordinator's name"
                  value={form.supportCoordinator.name}
                  onChange={(v) => set("supportCoordinator.name", v)}
                />
                <TextField
                  label="Coordinator's phone"
                  type="tel"
                  value={form.supportCoordinator.phone}
                  onChange={(v) => set("supportCoordinator.phone", v)}
                  error={err("supportCoordinator.phone")}
                />
                <TextField
                  label="Coordinator's email"
                  type="email"
                  value={form.supportCoordinator.email}
                  onChange={(v) => set("supportCoordinator.email", v)}
                  error={err("supportCoordinator.email")}
                />
              </>
            )}
          </FormGroup>
          <FormGroup
            icon={FileSignature}
            title="Who signs the service agreement?"
            description="The person who can agree to services on the participant's behalf."
          >
            <ContactFields
              {...contactProps}
              path="signatory"
              emailError={
                err("signatory.email") ?? (bookingSame ? err("booking.email") : undefined)
              }
            />
          </FormGroup>
          <FormGroup
            icon={Phone}
            title="Who should we call to book visits?"
            description="Our team calls this person to arrange each visit."
          >
            <div className="md:col-span-2">
              <Tick
                checked={bookingSame}
                onChange={(v) => {
                  setBookingSame(v);
                  if (!v) set("booking", { ...form.booking, ...resolved.signatory });
                }}
              >
                Same person who signs the service agreement
                {resolved.signatory.name && ` (${resolved.signatory.name})`}
              </Tick>
            </div>
            {!bookingSame && (
              <ContactFields {...contactProps} path="booking" emailError={err("booking.email")} />
            )}
            <div className="md:col-span-2">
              <Choice
                label="Preferred contact method"
                options={contactMethods}
                value={form.booking.method}
                onChange={(v) => set("booking.method", v)}
              />
            </div>
            <TextField
              label="Best time to contact"
              value={form.booking.preferredTime}
              onChange={(v) => set("booking.preferredTime", v)}
              placeholder="For example, weekday mornings"
            />
          </FormGroup>
        </>
      )}

      {shows("location") && (
        <FormGroup icon={MapPin} title="Where should the service happen?">
          <div className="md:col-span-2">
            <Choice
              label="Preferred service location"
              options={serviceLocations}
              value={form.location.type}
              onChange={(v) => set("location.type", v)}
            />
          </div>
          {inPerson && (
            <div className="md:col-span-2">
              <Tick
                checked={form.location.sameAsHome}
                onChange={(v) => set("location.sameAsHome", v)}
              >
                Same as the participant&apos;s current address
              </Tick>
            </div>
          )}
          {inPerson && !form.location.sameAsHome && (
            <>
              <div className="md:col-span-2">
                <TextField
                  label="Street address"
                  required
                  value={form.location.address.street}
                  onChange={(v) => set("location.address.street", v)}
                  error={err("location.address.street")}
                />
              </div>
              <TextField
                label="Suburb"
                value={form.location.address.suburb}
                onChange={(v) => set("location.address.suburb", v)}
              />
              <TextField
                label="Postcode"
                value={form.location.address.postcode}
                onChange={(v) => set("location.address.postcode", v)}
                error={err("location.address.postcode")}
              />
            </>
          )}
          {form.location.type !== "Home" && (
            <>
              <TextField
                label={`${form.location.type === "Telehealth" ? "Support person" : "Location"} contact name`}
                value={form.location.contactName}
                onChange={(v) => set("location.contactName", v)}
              />
              <TextField
                label="Contact phone"
                type="tel"
                value={form.location.contactPhone}
                onChange={(v) => set("location.contactPhone", v)}
                error={err("location.contactPhone")}
              />
              <TextField
                label="Contact email"
                type="email"
                value={form.location.contactEmail}
                onChange={(v) => set("location.contactEmail", v)}
                error={err("location.contactEmail")}
              />
              <TextField
                label="Access notes"
                value={form.location.contactNotes}
                onChange={(v) => set("location.contactNotes", v)}
                placeholder="Sign-in, parking, times that suit"
              />
            </>
          )}
        </FormGroup>
      )}

      {shows("supports") && (
        <>
          {err("supports") && (
            <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
              {err("supports")}
            </p>
          )}
          <SupportPicker
            value={form.supports}
            onChange={(v) => set("supports", v)}
            errorFor={err}
          />
        </>
      )}

      {shows("clinical") && (
        <>
          <FormGroup
            title="Health"
            description="As reported in the referral. A clinician confirms everything at the first visit."
          >
            <div className="md:col-span-2">
              <TextArea
                label="Accepted or primary diagnosis"
                value={form.clinical.diagnosis}
                onChange={(v) => set("clinical.diagnosis", v)}
                rows={3}
              />
            </div>
          </FormGroup>
          <FormGroup
            title="Safety"
            description="This helps us send the right clinician and keep everyone safe. If you're not sure, choose Unknown."
          >
            <div className="md:col-span-2">
              <Choice
                label="Are there behaviours of concern?"
                options={yesNoUnknown}
                value={form.clinical.behaviours}
                onChange={(v) => set("clinical.behaviours", v)}
              />
            </div>
            {form.clinical.behaviours === "Yes" && (
              <div className="md:col-span-2">
                <TextArea
                  label="Describe the behaviours of concern"
                  required
                  value={form.clinical.behavioursDetails}
                  onChange={(v) => set("clinical.behavioursDetails", v)}
                  error={err("clinical.behavioursDetails")}
                  rows={3}
                />
              </div>
            )}
            <div className="md:col-span-2">
              <Choice
                label="Is there any known risk to a visiting therapist?"
                options={yesNoUnknown}
                value={form.clinical.knownRisk}
                onChange={(v) => set("clinical.knownRisk", v)}
                hint="For example, animals, people at the address, or the environment."
              />
            </div>
            {form.clinical.knownRisk !== "No" && (
              <div className="md:col-span-2">
                <TextArea
                  label="Describe the risk"
                  required={form.clinical.knownRisk === "Yes"}
                  value={form.clinical.riskDetails}
                  onChange={(v) => set("clinical.riskDetails", v)}
                  error={err("clinical.riskDetails")}
                  rows={3}
                />
              </div>
            )}
            <div className="md:col-span-2">
              <Tick
                checked={form.clinical.personPresent}
                onChange={(v) => set("clinical.personPresent", v)}
              >
                A specific person must be present at visits
              </Tick>
            </div>
            {form.clinical.personPresent && (
              <div className="md:col-span-2">
                <TextField
                  label="Who, their relationship and phone"
                  required
                  value={form.clinical.personPresentDetails}
                  onChange={(v) => set("clinical.personPresentDetails", v)}
                  error={err("clinical.personPresentDetails")}
                />
              </div>
            )}
          </FormGroup>
        </>
      )}

      {shows("goals") && (
        <>
          <FormGroup title="Goals and comments">
            <div className="md:col-span-2">
              <TextArea
                label="NDIS goals, if known"
                value={form.goals}
                onChange={(v) => set("goals", v)}
                rows={4}
              />
            </div>
            <div className="md:col-span-2">
              <TextArea
                label="Additional comments or servicing requirements"
                value={form.comments}
                onChange={(v) => set("comments", v)}
                rows={4}
              />
            </div>
          </FormGroup>
          <FormGroup
            title="Documents"
            description="NDIS plan pages, referral letters or reports. PDF, JPG, PNG or Word, up to 5 MB each."
          >
            <div className="md:col-span-2">
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-card border border-dashed border-border-strong bg-canvas px-4 py-6 text-center hover:border-accent hover:bg-accent-tint">
                <FileUp className="size-6 text-accent" aria-hidden="true" />
                <span className="text-small font-semibold">Choose files</span>
                <span className="text-caption text-ink-500">Up to 6 files</span>
                <input
                  type="file"
                  multiple
                  accept={DOCUMENT_TYPES.join(",")}
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              {fileError && (
                <p role="alert" className="mt-2 text-small text-over">
                  {fileError}
                </p>
              )}
              {files.length > 0 && (
                <ul className="mt-3 flex flex-col gap-2">
                  {files.map((f) => (
                    <li
                      key={f.id}
                      className="flex flex-wrap items-center gap-3 rounded-control border border-border px-3 py-2"
                    >
                      <Paperclip className="size-4 text-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-small">{f.file.name}</span>
                      <div className="w-44">
                        <Select
                          aria-label={`What is ${f.file.name}?`}
                          value={f.kind}
                          onChange={(e) =>
                            setFiles((all) =>
                              all.map((x) =>
                                x.id === f.id ? { ...x, kind: e.target.value as DocumentKind } : x,
                              ),
                            )
                          }
                        >
                          {documentKinds.map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </Select>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${f.file.name}`}
                        onClick={() => setFiles((all) => all.filter((x) => x.id !== f.id))}
                        className="cursor-pointer rounded-control p-1.5 text-ink-500 hover:bg-canvas hover:text-over"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </FormGroup>
        </>
      )}

      {shows("review") && (
        <>
          <section aria-labelledby="review-title" className="flex flex-col gap-3">
            <h3 id="review-title" className="text-body font-semibold text-ink-900">
              Check before sending
            </h3>
            <ReviewCard title="Who is this for" onEdit={() => editStep(0)}>
              <ReviewRow label="Participant">
                <span className="font-semibold">
                  {form.participant.firstName} {form.participant.lastName}
                </span>
                {form.participant.address.suburb && `, ${form.participant.address.suburb}`}
              </ReviewRow>
              <ReviewRow label="Referred by">
                {form.submitter.name || "Not given"} ({form.submitter.role.toLowerCase()})
              </ReviewRow>
              {mode === "staff" && (
                <ReviewRow label="Photo">
                  {photo ? "Added; it moves to their record when accepted" : "None"}
                </ReviewRow>
              )}
            </ReviewCard>
            <ReviewCard title="Funding" onEdit={() => editStep(1)}>
              <ReviewRow label="Funding">
                {form.funding.source}
                {ndis && form.funding.planType ? ` · ${form.funding.planType}` : ""}
                {ndis && form.funding.planEndDate
                  ? ` · plan ends ${longDate(form.funding.planEndDate)}`
                  : ""}
                {planEnded && form.funding.planRenewing ? " (being renewed)" : ""}
              </ReviewRow>
            </ReviewCard>
            <ReviewCard title="Contacts and visits" onEdit={() => editStep(2)}>
              <ReviewRow label="Signs the agreement">
                {resolved.signatory.name || "Not given"} ({resolved.signatory.role.toLowerCase()})
              </ReviewRow>
              <ReviewRow label="Books visits">
                {bookingSame
                  ? "Same person"
                  : `${resolved.booking.name || "Not given"} (${resolved.booking.role.toLowerCase()})`}
                {` · by ${form.booking.method.toLowerCase()}`}
              </ReviewRow>
              <ReviewRow label="Support coordinator">
                {form.supportCoordinator.name || (hasCoordinator === "No" ? "None" : "Not given")}
              </ReviewRow>
              <ReviewRow label="Location">{form.location.type}</ReviewRow>
            </ReviewCard>
            <ReviewCard title="What's needed" onEdit={() => editStep(3)}>
              <ReviewRow label="Supports">
                {form.supports.length ? form.supports.map(supportLine).join("; ") : "None chosen"}
              </ReviewRow>
              <ReviewRow label="Safety">
                Behaviours of concern: {form.clinical.behaviours}. Known risk:{" "}
                {form.clinical.knownRisk}.
              </ReviewRow>
            </ReviewCard>
            <p className="text-caption text-ink-500">
              {files.length
                ? `${files.length} document${files.length === 1 ? "" : "s"} attached above.`
                : "No documents attached."}
            </p>
          </section>
          <div className="flex flex-col gap-3">
            <Tick
              checked={form.consent.privacy}
              onChange={(v) => set("consent.privacy", v)}
              error={err("consent.privacy")}
            >
              I have read how Medisense collects, stores and uses personal and health information,
              and agree to it being used to assess and deliver the services requested.
            </Tick>
            <Tick
              checked={form.consent.shareWithClinicians}
              onChange={(v) => set("consent.shareWithClinicians", v)}
              error={err("consent.shareWithClinicians")}
            >
              I agree that Medisense may share this referral with the clinicians involved in the
              participant&apos;s care.
            </Tick>
          </div>
          {Object.keys(errors).length > 0 && (
            <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
              Some answers need attention. The steps marked in red show where.
            </p>
          )}
          {submitError && (
            <p role="alert" className="rounded-control bg-over-bg px-3 py-2 text-small text-over">
              {submitError}
            </p>
          )}
        </>
      )}
    </div>
  );
  const isLast = step === steps.length - 1;
  /** Fills every step with fictional details and jumps to the review, for testing and demos. */
  const fillSample = (preset?: ReferralPreset) => {
    const sample = preset ? presetReferral(preset) : sampleReferral();
    // Remember which ready-made referral this is, so sending it takes it off the list.
    setPresetId(preset?.id ?? null);
    setForm(sample);
    setHasCoordinator(sample.supportCoordinator.name ? "Yes" : "No");
    setBookingSame(sameContact(sample.signatory, sample.booking));
    setErrors({});
    goTo(steps.length - 1);
  };
  const goBack = () => {
    setReviewing(false);
    setStep((s) => Math.max(0, s - 1));
  };

  // Inside the patient app: a phone-first layout with a sticky stepper and a sticky action bar.
  if (embedded) {
    return (
      <div className="flex min-h-dvh flex-col bg-surface">
        <header className="sticky top-0 z-10 border-b border-border bg-surface/95 px-5 pt-4 pb-3 backdrop-blur">
          <div className="flex items-baseline justify-between gap-3">
            <p className="label-caps text-accent">
              Step {step + 1} of {steps.length}
            </p>
            <SampleMenu compact onFill={fillSample} />
          </div>
          <h2 id="step-title" className="mt-1 type-display text-[26px] leading-[1.1]">
            {current.title}
          </h2>
          <p className="mt-0.5 text-caption text-ink-500">{current.caption}</p>
          <ol aria-label="Referral steps" className="mt-3 flex gap-1">
            {steps.map((s, i) => {
              const flagged = stepsWithErrors.has(i);
              return (
                <li key={s.id} className="flex-1">
                  <button
                    type="button"
                    aria-label={`Step ${i + 1}: ${s.title}`}
                    aria-current={i === step ? "step" : undefined}
                    disabled={i > reached}
                    onClick={() => i <= reached && goTo(i)}
                    className={cn(
                      "block h-1.5 w-full rounded-full transition-colors duration-300",
                      flagged
                        ? "bg-over-dot"
                        : i < step
                          ? "cursor-pointer bg-accent-fill"
                          : i === step
                            ? "bg-accent-fill/60"
                            : "bg-border",
                    )}
                  />
                </li>
              );
            })}
          </ol>
        </header>
        <div className="flex-1 px-5 pt-5 pb-8">
          {restoredNote && <div className="mb-5">{restoredNote}</div>}
          {body}
        </div>
        <footer className="sticky bottom-0 z-10 flex gap-2 border-t border-border bg-surface/95 px-5 py-3 backdrop-blur">
          {step > 0 && (
            <Button className="h-11 px-4" onClick={goBack} aria-label="Back">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Button>
          )}
          <Button
            variant="primary"
            className="h-11 flex-1 text-body"
            disabled={busy}
            onClick={isLast ? submit : next}
          >
            {isLast ? (busy ? "Sending…" : "Send referral") : "Continue"}
            {!isLast && <ArrowRight className="size-4" aria-hidden="true" />}
          </Button>
        </footer>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <nav aria-label="Referral steps" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <ol className="flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
          {steps.map((s, i) => {
            const done = i < step || (i <= reached && i !== step);
            const flagged = stepsWithErrors.has(i);
            return (
              <li key={s.id} className="flex-none">
                <button
                  type="button"
                  onClick={() => i <= reached && goTo(i)}
                  aria-current={i === step ? "step" : undefined}
                  disabled={i > reached}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-control px-2.5 py-2 text-left",
                    i === step ? "bg-surface shadow-hairline" : "hover:bg-surface/60",
                    i > reached ? "cursor-default opacity-60" : "cursor-pointer",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 flex-none items-center justify-center rounded-full text-caption font-bold",
                      flagged
                        ? "bg-over-bg text-over"
                        : done
                          ? "bg-accent-fill text-on-accent"
                          : i === step
                            ? "bg-ink-900 text-surface"
                            : "bg-canvas text-ink-500",
                    )}
                  >
                    {done && !flagged ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="hidden min-w-0 lg:block">
                    <span className="block text-small font-semibold">{s.title}</span>
                    <span className="block truncate text-caption text-ink-500">{s.caption}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 hidden items-start gap-2 text-caption text-ink-500 lg:flex">
          <Lock className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          Your answers are saved as a draft on this device until you send them.
        </p>
        <div className="mt-3">
          <SampleMenu onFill={fillSample} />
        </div>
      </nav>

      <section
        aria-labelledby="step-title"
        data-referral-step
        className="min-w-0 rounded-card border border-border bg-surface p-5 sm:p-7"
      >
        <p className="label-caps">
          Step {step + 1} of {steps.length}
        </p>
        <h2 id="step-title" className="mt-1 type-display text-h2">
          {current.title}
        </h2>
        {restoredNote}
        {!isLast && stepsWithErrors.has(step) && (
          <p
            role="alert"
            className="mt-3 rounded-control bg-over-bg px-3 py-2 text-small text-over"
          >
            {Object.keys(errors).length === 1
              ? "One answer on this step needs attention."
              : `${Object.keys(errors).length} answers on this step need attention.`}
          </p>
        )}
        <div className="mt-6">{body}</div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          {step > 0 ? (
            <Button onClick={goBack}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </Button>
          ) : mode === "staff" ? (
            <ButtonLink href="/care/referrals">Cancel</ButtonLink>
          ) : (
            <span />
          )}
          {step < steps.length - 1 ? (
            <Button variant="primary" onClick={next}>
              Continue
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button variant="primary" onClick={submit} disabled={busy}>
              {busy ? "Sending…" : "Send referral"}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * Role first, then details only when the form doesn't have them: choosing the participant, or a
 * named support coordinator, shows who that is instead of asking for them again.
 */
function ContactFields({
  path,
  form,
  set,
  err,
  emailError,
  onEditParticipant,
}: {
  path: "signatory" | "booking";
  form: ReferralInput;
  set: (path: string, value: unknown) => void;
  err: (path: string) => string | undefined;
  emailError?: string;
  onEditParticipant: () => void;
}) {
  const value = form[path];
  const linked = linkedContact(form, value.role);
  const fromParticipant = value.role === "Participant";
  return (
    <>
      <div className="md:col-span-2">
        <Choice
          label="Who is it?"
          options={contactRoles}
          value={value.role}
          onChange={(v) => set(`${path}.role`, v)}
        />
      </div>
      {linked ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-control bg-sunken px-4 py-3 md:col-span-2">
            <div className="min-w-0">
              <p className="text-small font-semibold text-ink-900">
                {linked.name || (fromParticipant ? "The participant" : "The coordinator")}
              </p>
              <p className="text-caption text-ink-700">
                {[linked.phone, linked.email].filter(Boolean).join(" · ") ||
                  "No phone or email given yet"}
              </p>
              <p className="mt-1 text-caption text-ink-500">
                {fromParticipant
                  ? "From the participant's details, so there's nothing more to enter here."
                  : "From the support coordinator's details above."}
              </p>
            </div>
            {fromParticipant && (
              <button
                type="button"
                onClick={onEditParticipant}
                className="cursor-pointer text-small font-semibold text-accent underline-offset-2 hover:underline"
              >
                Change
              </button>
            )}
          </div>
          {!linked.email.trim() && emailError && (
            <TextField
              label={fromParticipant ? "Participant's email" : "Coordinator's email"}
              type="email"
              value={linked.email}
              onChange={(v) =>
                set(fromParticipant ? "participant.email" : "supportCoordinator.email", v)
              }
              error={emailError}
            />
          )}
        </>
      ) : (
        <>
          <TextField label="Name" value={value.name} onChange={(v) => set(`${path}.name`, v)} />
          <TextField
            label="Phone"
            type="tel"
            value={value.phone}
            onChange={(v) => set(`${path}.phone`, v)}
            error={err(`${path}.phone`)}
          />
          <TextField
            label="Email"
            type="email"
            value={value.email}
            onChange={(v) => set(`${path}.email`, v)}
            error={emailError}
          />
        </>
      )}
    </>
  );
}

function ReviewCard({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-card border border-border px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-small font-semibold text-ink-900">{title}</h4>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit ${title.toLowerCase()}`}
          className="flex cursor-pointer items-center gap-1 rounded-control px-2 py-1 text-small font-semibold text-accent hover:bg-accent-tint"
        >
          <Pencil className="size-3.5" aria-hidden="true" /> Edit
        </button>
      </div>
      <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-small md:grid-cols-[170px_1fr]">
        {children}
      </dl>
    </div>
  );
}

function ReviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-ink-900">{children}</dd>
    </>
  );
}

function ReferralSent({
  sent,
  mode,
  name,
  embedded,
}: {
  sent: Sent;
  mode: "public" | "staff";
  name: string;
  embedded: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const link =
    typeof window === "undefined"
      ? `/refer/track/${sent.trackingToken}`
      : `${window.location.origin}/refer/track/${sent.trackingToken}`;
  return (
    <div className={embedded ? "px-5 py-8" : "mx-auto max-w-160"}>
      <div
        className={
          embedded ? "text-center" : "rounded-card border border-border bg-surface p-7 text-center"
        }
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-healthy-bg text-healthy">
          <CheckCircle2 className="size-8" aria-hidden="true" />
        </span>
        <h2 className="mt-4 type-display text-h1">Referral received</h2>
        <p className="mt-2 text-small text-ink-700">
          Thank you. {name ? `${name}'s` : "The"} referral is with our intake team. Your reference
          is
        </p>
        <p className="my-3 font-mono text-h1 tracking-widest">{sent.reference}</p>
        <div className="mt-5 rounded-card border-2 border-accent bg-accent-tint p-4 text-left">
          <p className="text-small font-semibold">
            {mode === "staff" ? "The participant's MRN" : "Your MRN (medical record number)"}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="flex-1 font-mono text-section font-semibold tracking-wide">
              {sent.appCode}
            </span>
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(sent.appCode);
                setCodeCopied(true);
              }}
            >
              {codeCopied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              {codeCopied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="mt-2 text-caption text-ink-700">
            {mode === "staff" ? "Give this to the family. They" : "Keep this MRN. You"} open the
            Medisense patient app, choose <strong>I have an MRN</strong> and enter it. Until the
            referral is accepted it shows progress; once accepted, the same MRN opens the app.
          </p>
        </div>
        <div className="mt-5 rounded-control border border-border bg-canvas p-4 text-left">
          <p className="text-small font-semibold">Your private tracking link</p>
          <p className="mt-1 text-caption text-ink-500">
            Keep this link. It shows the referral&apos;s progress and is where you answer any
            questions we have. Anyone with the link can see the status, so don&apos;t share it.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-control bg-surface px-3 py-2 text-caption">
              {link}
            </code>
            <Button
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(link);
                setCopied(true);
              }}
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {embedded ? (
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
          ) : mode === "staff" ? (
            <ButtonLink href={`/care/referrals/${sent.id}`} variant="primary">
              Open in intake
            </ButtonLink>
          ) : (
            <ButtonLink href={`/refer/track/${sent.trackingToken}`} variant="primary">
              Track this referral
            </ButtonLink>
          )}
          <Link
            href={mode === "staff" ? "/care/referrals" : "/refer"}
            className="self-center px-3 text-small font-semibold text-accent"
            onClick={() => mode === "public" && window.location.reload()}
          >
            {mode === "staff" ? "Back to referrals" : "Make another referral"}
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * "Fill sample data" with a menu: the ready-made test referrals not sent yet from this device
 * (sending one takes it off), a random one, and a way to bring the list back.
 */
function SampleMenu({
  onFill,
  compact = false,
}: {
  onFill: (preset?: ReferralPreset) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  const left = referralPresets.filter((p) => !used.includes(p.id));
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setUsed(usedPresets());
          setOpen(!open);
        }}
        className={cn(
          "flex cursor-pointer items-center gap-1.5 font-semibold text-accent hover:bg-accent-tint",
          compact
            ? "rounded-full border border-border-strong px-2.5 py-1 text-caption"
            : "w-full justify-center rounded-control border border-dashed border-border-strong px-3 py-2 text-caption hover:border-accent lg:w-auto",
        )}
      >
        <FlaskConical className="size-3.5" aria-hidden="true" /> Fill sample data
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-40 mt-1.5 w-80 rounded-card border border-border bg-raised p-1.5 text-ink-900 shadow-overlay",
            compact ? "right-0" : "left-0",
          )}
        >
          <p className="flex items-center justify-between px-2.5 pt-1.5 pb-1 label-caps">
            Test referrals <span className="normal-case">{left.length} left</span>
          </p>
          {left.length === 0 ? (
            <p className="px-2.5 py-2 text-caption text-ink-500">
              All ten are used. Reset the list to use them again.
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto">
              {left.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      onFill(p);
                    }}
                    className="flex w-full cursor-pointer items-start gap-2.5 rounded-control px-2.5 py-2 text-left hover:bg-accent-tint"
                  >
                    <span className="grid size-7 flex-none place-items-center rounded-full bg-accent-tint text-caption font-bold text-accent">
                      {p.first[0]}
                      {p.last[0]}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-small font-semibold">
                        {p.first} {p.last}
                      </span>
                      <span className="block text-caption text-ink-500">
                        {p.support} · {p.funding} · {p.suburb}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-1 flex gap-1 border-t border-border pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onFill();
              }}
              className="flex-1 cursor-pointer rounded-control px-2.5 py-2 text-left text-caption font-semibold text-accent hover:bg-accent-tint"
            >
              Random sample
            </button>
            {used.length > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  resetPresets();
                  setUsed([]);
                }}
                className="cursor-pointer rounded-control px-2.5 py-2 text-caption font-semibold text-ink-700 hover:bg-sunken"
              >
                Reset list ({used.length} used)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
